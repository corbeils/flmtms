import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { NewsEditor } from "@/components/news-editor";

export const Route = createFileRoute("/news/new")({
  component: NewNewsPage,
  head: () => ({ meta: [{ title: "New post — News" }] }),
});

function NewNewsPage() {
  const navigate = useNavigate();
  return <NewsEditor onSaved={(slug) => navigate({ to: "/news/$slug", params: { slug } })} />;
}
