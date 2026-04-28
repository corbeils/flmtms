import { useCallback, useEffect, useRef } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Underline from "@tiptap/extension-underline";
import { TextStyle } from "@tiptap/extension-text-style";
import FontFamily from "@tiptap/extension-font-family";
import { Color } from "@tiptap/extension-color";
import DOMPurify from "dompurify";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Quote,
  Undo,
  Redo,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import { useState } from "react";

const SOP_BUCKET = "sop-content";
const SIGNED_URL_TTL_SECONDS = 3600;

/** Extract the object path inside the sop-content bucket from a stored URL (signed or legacy public). */
function extractSopContentPath(url: string): string | null {
  if (!url) return null;
  const m = url.match(/\/object\/(?:public|sign)\/sop-content\/([^?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

async function signSopContentPath(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(SOP_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Find <img> tags that reference the sop-content bucket and refresh their src with a signed URL. */
async function resolveSignedImagesIn(container: HTMLElement) {
  const imgs = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      const explicit = img.getAttribute("data-sop-path");
      const path = explicit || extractSopContentPath(img.getAttribute("src") || "");
      if (!path) return;
      const signed = await signSopContentPath(path);
      if (signed) {
        img.setAttribute("src", signed);
        img.setAttribute("data-sop-path", path);
      }
    }),
  );
}

interface Props {
  value: string;
  onChange: (html: string) => void;
  editable?: boolean;
  placeholder?: string;
}

const FONTS = [
  { label: "Default", value: "" },
  { label: "Sans (Inter)", value: "Inter, sans-serif" },
  { label: "Serif", value: "Georgia, serif" },
  { label: "Monospace", value: "ui-monospace, SFMono-Regular, Menlo, monospace" },
  { label: "System", value: "system-ui, sans-serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: '"Times New Roman", serif' },
  { label: "Courier New", value: '"Courier New", monospace' },
];

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="sm"
      className="h-8 w-8 p-0"
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </Button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const onPickImage = () => fileInputRef.current?.click();

  const handleImageUpload = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        toast.error("Please select an image file");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error("Image too large (max 10 MB)");
        return;
      }
      setUploading(true);
      const ext = file.name.split(".").pop() || "png";
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from(SOP_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        setUploading(false);
        toast.error(error.message);
        return;
      }
      const signed = await signSopContentPath(path);
      if (!signed) {
        setUploading(false);
        toast.error("Could not generate a preview URL for this image.");
        return;
      }
      // Insert image with data-sop-path so we can re-sign it on every render.
      editor
        .chain()
        .focus()
        .setImage({ src: signed, alt: file.name, "data-sop-path": path } as any)
        .run();
      setUploading(false);
    },
    [editor],
  );

  const currentFont =
    (editor.getAttributes("textStyle").fontFamily as string | undefined) ?? "";

  return (
    <div className="flex flex-wrap items-center gap-1 border-b p-2 bg-muted/30 rounded-t-md">
      <Select
        value={currentFont}
        onValueChange={(v) => {
          if (!v) editor.chain().focus().unsetFontFamily().run();
          else editor.chain().focus().setFontFamily(v).run();
        }}
      >
        <SelectTrigger className="h-8 w-[150px] text-xs">
          <SelectValue placeholder="Font" />
        </SelectTrigger>
        <SelectContent>
          {FONTS.map((f) => (
            <SelectItem key={f.label} value={f.value || "__default"}
              onSelect={(e) => {
                e.preventDefault();
                if (!f.value) editor.chain().focus().unsetFontFamily().run();
                else editor.chain().focus().setFontFamily(f.value).run();
              }}
            >
              <span style={{ fontFamily: f.value || undefined }}>{f.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="w-px h-6 bg-border mx-1" />

      <ToolbarButton
        title="Bold"
        active={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Italic"
        active={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Underline"
        active={editor.isActive("underline")}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Strikethrough"
        active={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-4 w-4" />
      </ToolbarButton>

      <div className="w-px h-6 bg-border mx-1" />

      <ToolbarButton
        title="Heading 1"
        active={editor.isActive("heading", { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 2"
        active={editor.isActive("heading", { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 3"
        active={editor.isActive("heading", { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="h-4 w-4" />
      </ToolbarButton>

      <div className="w-px h-6 bg-border mx-1" />

      <ToolbarButton
        title="Bullet list"
        active={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Ordered list"
        active={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" />
      </ToolbarButton>
      <ToolbarButton
        title="Quote"
        active={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="h-4 w-4" />
      </ToolbarButton>

      <div className="w-px h-6 bg-border mx-1" />

      <input
        type="color"
        title="Text color"
        className="h-8 w-8 rounded cursor-pointer border bg-transparent p-0.5"
        value={(editor.getAttributes("textStyle").color as string) || "#000000"}
        onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
      />

      <div className="w-px h-6 bg-border mx-1" />

      <ToolbarButton title="Insert image" onClick={onPickImage} disabled={uploading}>
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
      </ToolbarButton>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageUpload(f);
          e.target.value = "";
        }}
      />

      <div className="ml-auto flex items-center gap-1">
        <ToolbarButton
          title="Undo"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          <Undo className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Redo"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          <Redo className="h-4 w-4" />
        </ToolbarButton>
      </div>
    </div>
  );
}

// Custom Image extension that preserves a `data-sop-path` attribute so we can
// re-sign the URL on every render (signed URLs expire).
const SopImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      "data-sop-path": {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute("data-sop-path"),
        renderHTML: (attrs) =>
          attrs["data-sop-path"] ? { "data-sop-path": attrs["data-sop-path"] } : {},
      },
    };
  },
});

export function RichEditor({ value, onChange, editable = true, placeholder }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      FontFamily.configure({ types: ["textStyle"] }),
      Color.configure({ types: ["textStyle"] }),
      SopImage.configure({ inline: false, allowBase64: false }),
    ],
    content: value || "",
    editable,
    editorProps: {
      attributes: {
        class:
          "prose prose-sm md:prose-base max-w-none min-h-[300px] p-4 focus:outline-none [&_img]:rounded-md [&_img]:max-w-full [&_img]:h-auto [&_img]:my-3",
        "data-placeholder": placeholder ?? "",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    immediatelyRender: false,
  });

  // Refresh signed URLs for every SOP-bucket image already present in the editor DOM.
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom as HTMLElement;
    void resolveSignedImagesIn(dom);
  }, [editor, value]);

  if (!editor) {
    return (
      <div className="border rounded-md min-h-[300px] flex items-center justify-center text-sm text-muted-foreground">
        Loading editor…
      </div>
    );
  }

  return (
    <div className="border rounded-md bg-background">
      {editable && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

export function RichContentView({ html }: { html: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const clean = DOMPurify.sanitize(html ?? "", {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur"],
    ADD_ATTR: ["data-sop-path"],
  });

  useEffect(() => {
    if (containerRef.current) {
      void resolveSignedImagesIn(containerRef.current);
    }
  }, [clean]);

  return (
    <div
      ref={containerRef}
      className="prose prose-sm md:prose-base max-w-none text-foreground leading-relaxed [&_img]:rounded-md [&_img]:max-w-full [&_img]:h-auto [&_img]:my-3"
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
