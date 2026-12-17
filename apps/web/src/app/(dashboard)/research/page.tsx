import type { Metadata } from "next";
import { KeywordResearch } from "@/features/research/keyword-research";

export const metadata: Metadata = {
  title: "Keyword Research",
  description: "Phân tích, lọc và nhóm bộ từ khóa theo dữ liệu có nguồn gốc.",
};

export default function ResearchPage() {
  return <KeywordResearch />;
}
