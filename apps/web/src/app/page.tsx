import { Shell } from "./_components/ui";
import { StudioHub } from "./_components/studio-hub";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <Shell
      title="Hupuna AI Studio"
      description="Trung tâm công cụ AI nội bộ phục vụ SEO, nội dung và hình ảnh."
    >
      <StudioHub />
    </Shell>
  );
}
