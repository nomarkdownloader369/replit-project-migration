import { createFileRoute } from "@tanstack/react-router";
import { VideoPublisher } from "@/components/site/VideoPublisher";

export const Route = createFileRoute("/admin/publish")({
  head: () => ({ meta: [
    { title: "Video Importer — PureXDark" }, { name: "description", content: "Import and publish videos in the PureXDark archive." },
    { property: "og:title", content: "Video Importer — PureXDark" }, { property: "og:description", content: "Import and publish videos in the PureXDark archive." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: VideoPublisher,
});

