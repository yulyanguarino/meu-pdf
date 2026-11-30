import { memo } from "react";
import { MessageSquareText } from "lucide-react";
import type { EditObject, RectTuple, Rotation } from "@/types";
import { rgbCss } from "@/lib/utils";
import { CSS_FONT, NOTE_SIZE, contentSize, smoothPath } from "./objects";

/** Group that rotates its content (clockwise) around the center of `rect`. */
function Rotated({
  rect,
  rotate,
  children,
}: {
  rect: RectTuple;
  rotate: Rotation;
  children: (box: { x: number; y: number; w: number; h: number }) => React.ReactNode;
}) {
  const cx = (rect[0] + rect[2]) / 2;
  const cy = (rect[1] + rect[3]) / 2;
  const { w, h } = contentSize(rect, rotate);
  return (
    <g transform={rotate ? `rotate(${rotate} ${cx} ${cy})` : undefined}>
      {children({ x: cx - w / 2, y: cy - h / 2, w, h })}
    </g>
  );
}

export const ObjectView = memo(function ObjectView({
  obj,
  hidden,
}: {
  obj: EditObject;
  /** Hide the content (e.g. while it is being edited in place). */
  hidden?: boolean;
}) {
  switch (obj.type) {
    case "text":
      return (
        <Rotated rect={obj.rect} rotate={obj.rotate}>
          {({ x, y, w, h }) =>
            hidden ? null : (
              <foreignObject x={x} y={y} width={w} height={h} style={{ overflow: "visible" }}>
                <div
                  style={{
                    fontFamily: CSS_FONT[obj.font_family],
                    fontSize: obj.font_size,
                    lineHeight: 1.2,
                    color: rgbCss(obj.color),
                    fontWeight: obj.bold ? 700 : 400,
                    fontStyle: obj.italic ? "italic" : "normal",
                    textAlign: obj.align,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "break-word",
                  }}
                >
                  {obj.text}
                </div>
              </foreignObject>
            )
          }
        </Rotated>
      );

    case "image":
    case "signature":
      return (
        <Rotated rect={obj.rect} rotate={obj.rotate}>
          {({ x, y, w, h }) => (
            <image
              href={obj.data_url}
              x={x}
              y={y}
              width={w}
              height={h}
              opacity={obj.opacity}
              preserveAspectRatio="none"
            />
          )}
        </Rotated>
      );

    case "stamp":
      return (
        <Rotated rect={obj.rect} rotate={obj.rotate}>
          {({ x, y, w, h }) => {
            const border = Math.max(1.5, Math.min(w, h) * 0.05);
            const fontSize = Math.max(
              6,
              Math.min(h * 0.5, (w / Math.max(1, obj.text.length)) * 1.6),
            );
            return (
              <>
                <rect
                  x={x + border / 2}
                  y={y + border / 2}
                  width={w - border}
                  height={h - border}
                  rx={Math.min(w, h) * 0.12}
                  fill="none"
                  stroke={rgbCss(obj.color)}
                  strokeWidth={border}
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily={CSS_FONT.sans}
                  fontWeight={700}
                  fontSize={fontSize}
                  fill={rgbCss(obj.color)}
                >
                  {obj.text.toUpperCase()}
                </text>
              </>
            );
          }}
        </Rotated>
      );

    case "ink":
      return (
        <g
          fill="none"
          stroke={rgbCss(obj.color)}
          strokeWidth={obj.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={obj.opacity}
        >
          {obj.paths.map((p, i) => (
            <path key={i} d={smoothPath(p)} />
          ))}
        </g>
      );

    case "rect":
    case "ellipse": {
      const [x0, y0, x1, y1] = obj.rect;
      const common = {
        fill: obj.fill ? rgbCss(obj.fill) : "none",
        stroke: rgbCss(obj.stroke),
        strokeWidth: obj.width,
        opacity: obj.opacity,
      };
      return obj.type === "rect" ? (
        <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} {...common} />
      ) : (
        <ellipse
          cx={(x0 + x1) / 2}
          cy={(y0 + y1) / 2}
          rx={(x1 - x0) / 2}
          ry={(y1 - y0) / 2}
          {...common}
        />
      );
    }

    case "line":
    case "arrow": {
      const [x1, y1] = obj.start;
      const [x2, y2] = obj.end;
      const color = rgbCss(obj.stroke);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(8, obj.width * 4);
      const p1 = [x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45)];
      const p2 = [x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45)];
      return (
        <g opacity={obj.opacity}>
          <line
            x1={x1}
            y1={y1}
            x2={obj.type === "arrow" ? x2 - head * 0.6 * Math.cos(angle) : x2}
            y2={obj.type === "arrow" ? y2 - head * 0.6 * Math.sin(angle) : y2}
            stroke={color}
            strokeWidth={obj.width}
            strokeLinecap="round"
          />
          {obj.type === "arrow" && (
            <polygon points={`${x2},${y2} ${p1.join(",")} ${p2.join(",")}`} fill={color} />
          )}
        </g>
      );
    }

    case "highlight":
      return (
        <g style={{ mixBlendMode: "multiply" }} opacity={obj.opacity}>
          {obj.rects.map(([x0, y0, x1, y1], i) => (
            <rect key={i} x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={rgbCss(obj.color)} />
          ))}
        </g>
      );

    case "note":
      return (
        <g>
          <rect
            x={obj.point[0]}
            y={obj.point[1]}
            width={NOTE_SIZE}
            height={NOTE_SIZE}
            rx={4}
            fill={rgbCss(obj.color)}
            stroke="rgba(0,0,0,0.25)"
            strokeWidth={0.75}
          />
          <foreignObject x={obj.point[0] + 3} y={obj.point[1] + 3} width={12} height={12}>
            <MessageSquareText size={12} color="#1f2937" strokeWidth={2.25} />
          </foreignObject>
        </g>
      );

    case "text_edit": {
      const [x0, y0, x1, y1] = obj.bbox;
      return (
        <g>
          <rect x={x0 - 1} y={y0 - 1} width={x1 - x0 + 2} height={y1 - y0 + 2} fill="#fff" />
          {!hidden && (
            <text
              x={obj.origin[0]}
              y={obj.origin[1]}
              fontFamily={CSS_FONT[obj.font_family]}
              fontSize={obj.font_size}
              fontWeight={obj.bold ? 700 : 400}
              fontStyle={obj.italic ? "italic" : "normal"}
              fill={rgbCss(obj.color)}
              style={{ whiteSpace: "pre" }}
            >
              {obj.text}
            </text>
          )}
        </g>
      );
    }
  }
});
