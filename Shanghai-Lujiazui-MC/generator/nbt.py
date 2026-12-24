"""
Pure-Python Minecraft Java Edition 1.20.4 Binary NBT Encoder & Decoder.

Supports all 13 standard NBT tag types (big-endian) and gzip compression
for level.dat as well as raw/zlib payloads for Anvil .mca chunk sections.
"""

from __future__ import annotations

import gzip
import io
import struct
from dataclasses import dataclass
from typing import Any, Dict, List, Tuple, Union

TAG_END = 0
TAG_BYTE = 1
TAG_SHORT = 2
TAG_INT = 3
TAG_LONG = 4
TAG_FLOAT = 5
TAG_DOUBLE = 6
TAG_BYTE_ARRAY = 7
TAG_STRING = 8
TAG_LIST = 9
TAG_COMPOUND = 10
TAG_INT_ARRAY = 11
TAG_LONG_ARRAY = 12


@dataclass(slots=True)
class Byte:
    value: int


@dataclass(slots=True)
class Short:
    value: int


@dataclass(slots=True)
class Int:
    value: int


@dataclass(slots=True)
class Long:
    value: int


@dataclass(slots=True)
class Float:
    value: float


@dataclass(slots=True)
class Double:
    value: float


@dataclass(slots=True)
class ByteArray:
    data: bytes  # raw bytes (int8 array)


@dataclass(slots=True)
class String:
    value: str


@dataclass(slots=True)
class ListTag:
    elem_type: int
    items: List[Any]


@dataclass(slots=True)
class Compound:
    tags: Dict[str, Any]


@dataclass(slots=True)
class IntArray:
    values: Any  # sequence or numpy int32 array


@dataclass(slots=True)
class LongArray:
    values: Any  # sequence or numpy int64 array


_STRUCT_BYTE = struct.Struct(">b")
_STRUCT_SHORT = struct.Struct(">h")
_STRUCT_USHORT = struct.Struct(">H")
_STRUCT_INT = struct.Struct(">i")
_STRUCT_LONG = struct.Struct(">q")
_STRUCT_FLOAT = struct.Struct(">f")
_STRUCT_DOUBLE = struct.Struct(">d")


def _tag_id(obj: Any) -> int:
    t = type(obj)
    if t is Compound:
        return TAG_COMPOUND
    if t is ListTag:
        return TAG_LIST
    if t is String or t is str:
        return TAG_STRING
    if t is Int or t is int:
        return TAG_INT
    if t is Byte:
        return TAG_BYTE
    if t is Short:
        return TAG_SHORT
    if t is Long:
        return TAG_LONG
    if t is Float:
        return TAG_FLOAT
    if t is Double or t is float:
        return TAG_DOUBLE
    if t is ByteArray:
        return TAG_BYTE_ARRAY
    if t is IntArray:
        return TAG_INT_ARRAY
    if t is LongArray:
        return TAG_LONG_ARRAY
    raise TypeError(f"Unsupported NBT value type: {t}")


def _write_string(buf: io.BytesIO, s: str) -> None:
    b = s.encode("utf-8")
    buf.write(_STRUCT_USHORT.pack(len(b)))
    buf.write(b)


def _write_payload(buf: io.BytesIO, tid: int, obj: Any) -> None:
    if tid == TAG_BYTE:
        buf.write(_STRUCT_BYTE.pack(obj.value))
    elif tid == TAG_SHORT:
        buf.write(_STRUCT_SHORT.pack(obj.value))
    elif tid == TAG_INT:
        v = obj.value if isinstance(obj, Int) else obj
        buf.write(_STRUCT_INT.pack(v))
    elif tid == TAG_LONG:
        buf.write(_STRUCT_LONG.pack(obj.value))
    elif tid == TAG_FLOAT:
        buf.write(_STRUCT_FLOAT.pack(obj.value))
    elif tid == TAG_DOUBLE:
        v = obj.value if isinstance(obj, Double) else obj
        buf.write(_STRUCT_DOUBLE.pack(v))
    elif tid == TAG_BYTE_ARRAY:
        data = obj.data
        buf.write(_STRUCT_INT.pack(len(data)))
        buf.write(data)
    elif tid == TAG_STRING:
        s = obj.value if isinstance(obj, String) else obj
        _write_string(buf, s)
    elif tid == TAG_LIST:
        items = obj.items
        elem_type = obj.elem_type if items else TAG_END
        buf.write(_STRUCT_BYTE.pack(elem_type))
        buf.write(_STRUCT_INT.pack(len(items)))
        for item in items:
            _write_payload(buf, elem_type, item)
    elif tid == TAG_COMPOUND:
        for name, val in obj.tags.items():
            child_tid = _tag_id(val)
            buf.write(_STRUCT_BYTE.pack(child_tid))
            _write_string(buf, name)
            _write_payload(buf, child_tid, val)
        buf.write(b"\x00")
    elif tid == TAG_INT_ARRAY:
        vals = obj.values
        buf.write(_STRUCT_INT.pack(len(vals)))
        if hasattr(vals, "astype"):
            buf.write(vals.astype(">i4", copy=False).tobytes())
        else:
            buf.write(struct.pack(f">{len(vals)}i", *vals))
    elif tid == TAG_LONG_ARRAY:
        vals = obj.values
        buf.write(_STRUCT_INT.pack(len(vals)))
        if hasattr(vals, "astype"):
            buf.write(vals.astype(">i8", copy=False).tobytes())
        else:
            buf.write(struct.pack(f">{len(vals)}q", *vals))
    else:
        raise ValueError(f"Unknown NBT tag id: {tid}")


def dumps(root: Compound, root_name: str = "") -> bytes:
    """Serialize a root Compound into raw NBT bytes."""
    buf = io.BytesIO()
    buf.write(b"\x0a")
    _write_string(buf, root_name)
    _write_payload(buf, TAG_COMPOUND, root)
    return buf.getvalue()


def dump_gzip(root: Compound, path: str, root_name: str = "") -> None:
    """Write a gzip-compressed NBT file (such as level.dat)."""
    raw = dumps(root, root_name=root_name)
    with gzip.open(path, "wb") as f:
        f.write(raw)


# ---------------- Decoder (for strict validation & inspection) ----------------

class _Reader:
    __slots__ = ("data", "pos")

    def __init__(self, data: bytes):
        self.data = data
        self.pos = 0

    def read(self, n: int) -> bytes:
        end = self.pos + n
        if end > len(self.data):
            raise EOFError("Unexpected EOF while decoding NBT")
        out = self.data[self.pos:end]
        self.pos = end
        return out

    def read_fmt(self, st: struct.Struct) -> Any:
        val = st.unpack_from(self.data, self.pos)[0]
        self.pos += st.size
        return val

    def read_string(self) -> str:
        length = self.read_fmt(_STRUCT_USHORT)
        return self.read(length).decode("utf-8")

    def read_payload(self, tid: int) -> Any:
        if tid == TAG_BYTE:
            return self.read_fmt(_STRUCT_BYTE)
        if tid == TAG_SHORT:
            return self.read_fmt(_STRUCT_SHORT)
        if tid == TAG_INT:
            return self.read_fmt(_STRUCT_INT)
        if tid == TAG_LONG:
            return self.read_fmt(_STRUCT_LONG)
        if tid == TAG_FLOAT:
            return self.read_fmt(_STRUCT_FLOAT)
        if tid == TAG_DOUBLE:
            return self.read_fmt(_STRUCT_DOUBLE)
        if tid == TAG_BYTE_ARRAY:
            n = self.read_fmt(_STRUCT_INT)
            return self.read(n)
        if tid == TAG_STRING:
            return self.read_string()
        if tid == TAG_LIST:
            et = self.read_fmt(_STRUCT_BYTE)
            n = self.read_fmt(_STRUCT_INT)
            return [self.read_payload(et) for _ in range(n)]
        if tid == TAG_COMPOUND:
            out: Dict[str, Any] = {}
            while True:
                ct = self.read_fmt(_STRUCT_BYTE)
                if ct == TAG_END:
                    break
                name = self.read_string()
                out[name] = self.read_payload(ct)
            return out
        if tid == TAG_INT_ARRAY:
            n = self.read_fmt(_STRUCT_INT)
            raw = self.read(n * 4)
            return list(struct.unpack(f">{n}i", raw))
        if tid == TAG_LONG_ARRAY:
            n = self.read_fmt(_STRUCT_INT)
            raw = self.read(n * 8)
            return list(struct.unpack(f">{n}q", raw))
        raise ValueError(f"Invalid NBT tag id {tid}")


def loads(data: bytes) -> Tuple[str, Dict[str, Any]]:
    """Decode raw NBT bytes into (root_name, dict)."""
    r = _Reader(data)
    root_tid = r.read_fmt(_STRUCT_BYTE)
    if root_tid != TAG_COMPOUND:
        raise ValueError(f"Expected root TAG_Compound (10), got {root_tid}")
    root_name = r.read_string()
    payload = r.read_payload(TAG_COMPOUND)
    if r.pos != len(data):
        raise ValueError(f"Trailing bytes after NBT root: {len(data) - r.pos}")
    return root_name, payload


def load_gzip(path: str) -> Tuple[str, Dict[str, Any]]:
    with gzip.open(path, "rb") as f:
        return loads(f.read())
