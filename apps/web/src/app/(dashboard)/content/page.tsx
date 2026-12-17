import type { Metadata } from "next";
import { ContentStudio } from "@/features/content/content-studio";

export const metadata: Metadata = {
  title: "Content Studio",
  description:
    "Điều hành toàn bộ vòng đời nội dung SEO từ research đến monitoring.",
};

export default function ContentPage() {
  return <ContentStudio initialItems={[]} />;
}
