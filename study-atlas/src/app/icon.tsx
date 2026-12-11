import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#f1faf7",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        <div
          style={{
            alignItems: "center",
            background: "#050807",
            borderRadius: 132,
            display: "flex",
            height: 360,
            justifyContent: "center",
            width: 360,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 999,
              height: 150,
              width: 150,
            }}
          />
          <div
            style={{
              background: "#050807",
              borderRadius: 999,
              height: 82,
              marginLeft: -116,
              width: 82,
            }}
          />
        </div>
      </div>
    ),
    size,
  );
}
