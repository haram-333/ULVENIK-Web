import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ULVENIK",
    short_name: "ULVENIK",
    description:
      "Record everything. Organise everything. Never lose your dog's journey.",
    start_url: "/",
    display: "standalone",
    background_color: "#121212",
    theme_color: "#2F5D50",
    icons: [
      {
        src: "/brand/app_icon_solid.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/brand/white_mountain_only.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
