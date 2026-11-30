"""Request/response schemas shared by the API and the services.

Coordinates of edit objects are PDF points in the *unrotated* page space,
origin at the top-left corner of the crop box (the same space pdf.js uses
when a page is rendered with rotation 0).
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field

Color = tuple[float, float, float]  # RGB, 0..1
Rect = tuple[float, float, float, float]  # x0, y0, x1, y1
Point = tuple[float, float]
QuarterTurn = Literal[0, 90, 180, 270]


class _Obj(BaseModel):
    id: str = ""


class TextObject(_Obj):
    type: Literal["text"]
    rect: Rect
    text: str
    font_size: float = 14
    font_family: Literal["sans", "serif", "mono"] = "sans"
    bold: bool = False
    italic: bool = False
    color: Color = (0, 0, 0)
    align: Literal["left", "center", "right"] = "left"
    rotate: QuarterTurn = 0  # clockwise, applied around the rect center


class ImageObject(_Obj):
    type: Literal["image", "signature"]
    rect: Rect
    data_url: str
    rotate: QuarterTurn = 0  # clockwise, applied around the rect center
    opacity: float = 1.0


class StampObject(_Obj):
    type: Literal["stamp"]
    rect: Rect
    text: str
    color: Color = (0.8, 0.1, 0.1)
    rotate: QuarterTurn = 0  # clockwise, applied around the rect center


class InkObject(_Obj):
    type: Literal["ink"]
    paths: list[list[Point]]
    color: Color = (0, 0, 0)
    width: float = 2
    opacity: float = 1.0


class ShapeObject(_Obj):
    type: Literal["rect", "ellipse"]
    rect: Rect
    stroke: Color = (0, 0, 0)
    fill: Color | None = None
    width: float = 2
    opacity: float = 1.0


class LineObject(_Obj):
    type: Literal["line", "arrow"]
    start: Point
    end: Point
    stroke: Color = (0, 0, 0)
    width: float = 2
    opacity: float = 1.0


class HighlightObject(_Obj):
    type: Literal["highlight"]
    rects: list[Rect]
    color: Color = (1, 0.85, 0)
    opacity: float = 0.5


class NoteObject(_Obj):
    type: Literal["note"]
    point: Point
    text: str
    author: str = ""
    color: Color = (1, 0.8, 0.2)


class TextEditObject(_Obj):
    """Replaces an existing run of text on the page."""

    type: Literal["text_edit"]
    bbox: Rect
    origin: Point
    text: str
    font_size: float
    font_family: Literal["sans", "serif", "mono"] = "sans"
    bold: bool = False
    italic: bool = False
    color: Color = (0, 0, 0)


EditObject = Annotated[
    TextObject
    | ImageObject
    | StampObject
    | InkObject
    | ShapeObject
    | LineObject
    | HighlightObject
    | NoteObject
    | TextEditObject,
    Field(discriminator="type"),
]


class PageSpec(BaseModel):
    kind: Literal["doc", "blank"] = "doc"
    doc_id: str | None = None
    index: int | None = None
    rotation: QuarterTurn = 0  # rotation added by the user, on top of the source /Rotate
    width: float | None = None  # blank pages only (points)
    height: float | None = None
    objects: list[EditObject] = Field(default_factory=list)


class ExportRequest(BaseModel):
    pages: list[PageSpec]
    output_path: str | None = None


class SplitRequest(BaseModel):
    pages: list[PageSpec]
    ranges: list[tuple[int, int]]  # 0-based inclusive indexes into `pages`
    output_dir: str | None = None
    base_name: str = "documento"


class OpenPathRequest(BaseModel):
    path: str


class DocumentInfo(BaseModel):
    id: str
    name: str
    page_count: int
    pages: list[PageInfo]
    path: str | None = None


class PageInfo(BaseModel):
    width: float  # unrotated, points
    height: float
    rotation: int


DocumentInfo.model_rebuild()


class TextSpan(BaseModel):
    text: str
    bbox: Rect
    origin: Point
    font: str
    font_family: Literal["sans", "serif", "mono"]
    font_size: float
    bold: bool
    italic: bool
    color: Color


class SignatureIn(BaseModel):
    name: str = "Assinatura"
    data_url: str


class Signature(SignatureIn):
    id: int
    created_at: str


class StampIn(BaseModel):
    text: str
    color: Color = (0.8, 0.1, 0.1)


class Stamp(StampIn):
    id: int


class RecentFile(BaseModel):
    path: str
    name: str
    opened_at: str
