import { defineConfig, fontProviders } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// i18n: tiếng Việt là ngôn ngữ mặc định, root `/` redirect sang `/vi/`.
// `prefixDefaultLocale: true` để URL luôn chứa `/vi/` hoặc `/en/` cho rõ ràng.
export default defineConfig({
  i18n: {
    defaultLocale: "vi",
    locales: ["vi", "en"],
    routing: {
      prefixDefaultLocale: true,
      // Tắt auto redirect vì src/pages/index.astro tự xử lý
      // (đọc localStorage.lang để nhớ lựa chọn ngôn ngữ của khách).
      redirectToDefaultLocale: false,
    },
  },
  // Font: Astro tải về lúc build và tự host cùng site (khách không gọi server ngoài).
  // Dùng Fontsource vì Google trả kèm ~120 file chữ Nhật cho Dela Gothic One.
  // Cả 2 font đều có subset tiếng Việt nên dấu không bị rơi về font hệ thống.
  fonts: [
    {
      // Tiêu đề: nét đậm kiểu poster anime Nhật
      provider: fontProviders.fontsource(),
      name: "Dela Gothic One",
      cssVariable: "--font-dela",
      weights: [400],
      styles: ["normal"],
      subsets: ["latin", "vietnamese"],
    },
    {
      // Nội dung: thiết kế riêng cho tiếng Việt
      provider: fontProviders.fontsource(),
      name: "Be Vietnam Pro",
      cssVariable: "--font-bevn",
      weights: [400, 500, 600, 700],
      styles: ["normal"],
      subsets: ["latin", "vietnamese"],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
