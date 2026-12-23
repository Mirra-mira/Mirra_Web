// Cách tính tạm tính gói VTuber. Dùng chung cho khu chọn gói ở trang chủ và
// trang đặt commission, để 2 nơi không bao giờ ra 2 con số khác nhau.
// Giá đọc từ content/packages.json, không ghi cứng ở đây.
import packages from "../../content/packages.json";
import { formatPrice, type Locale } from "../i18n";

export interface VtuberPick {
  package: string; // "A" | "B" | "C"
  level: "basic" | "detail";
  arkit: boolean;
  anims: string[];
  shapes: number;
  missingRef: boolean;
}
export interface Line {
  label: string;
  amount: number;
}

// Tùy chọn nào áp dụng cho gói nào (theo điều khoản)
export const ARKIT_PACKAGES = ["A", "C"];
export const ANIM_PACKAGES = ["B", "C"];
// Khóa sessionStorage để mang lựa chọn từ trang chủ sang trang đặt
export const PICK_KEY = "mirra.book.pick";

export const money = (n: number, locale: Locale) => formatPrice({ vnd: n, usd: n }, locale);

export function vtuberLines(pick: VtuberPick, locale: Locale): Line[] {
  const cur = locale === "vi" ? "vnd" : "usd";
  const pkg = packages.packages.find((p) => p.id === pick.package);
  if (!pkg) return [];
  const extra = (id: string) => packages.surcharges.find((s) => s.id === id) as any;
  const levelName = {
    basic: { vi: "Cơ bản", en: "Basic" },
    detail: { vi: "Chi tiết", en: "Detail" },
  }[pick.level][locale];

  const base = pkg[pick.level][cur];
  const lines: Line[] = [{ label: `${pkg.name[locale]} (${levelName})`, amount: base }];

  if (pick.arkit && ARKIT_PACKAGES.includes(pick.package)) {
    const a = extra("arkit");
    lines.push({ label: a.label[locale], amount: a.price[pick.level][cur] });
  }
  if (ANIM_PACKAGES.includes(pick.package)) {
    for (const a of packages.animations.items) {
      if (pick.anims.includes(a.id)) {
        lines.push({ label: `Animation ${a.label[locale]}`, amount: a.price[cur] });
      }
    }
  }
  if (pick.shapes > 0) {
    const b = extra("extra_blendshape");
    lines.push({ label: `${b.label[locale]} × ${pick.shapes}`, amount: pick.shapes * b.price[cur] });
  }
  if (pick.missingRef) {
    // Phụ phí tính trên GIÁ GỐC của gói, không tính trên các phần thêm
    const m = extra("missing_reference");
    const percent = m.price.percentOfPackage;
    lines.push({ label: `${m.label[locale]} (${percent}%)`, amount: Math.round((base * percent) / 100) });
  }
  return lines;
}

export const sum = (lines: Line[]) => lines.reduce((s, l) => s + l.amount, 0);
