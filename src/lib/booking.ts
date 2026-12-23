// Bộ câu hỏi của trang đặt commission (/vi/book, /en/book).
// Lấy từ 2 Google Form cũ. Muốn sửa câu chữ, thêm đáp án thì sửa ở đây.
//
//   • when : chỉ hiện câu hỏi khi câu khác có 1 trong các giá trị này
//   • block: chọn đáp án này thì không nhận đơn được, form báo ngay tại chỗ
//   • other: đáp án "Khác", kèm ô tự điền
//
// THÊM CÂU HỎI MỚI (id mới) thì nhớ thêm cột cùng id vào COLUMNS trong
// tools/order-receiver.gs, nếu không câu trả lời sẽ không vào Google Sheet.
import packages from "../../content/packages.json";
import { formatPrice, type Locale } from "../i18n";
import { ANIM_PACKAGES, ARKIT_PACKAGES } from "./estimate";

type Text = Record<Locale, string>;
export interface Option {
  id: string;
  label: Text;
  note?: Text;
  block?: boolean;
  other?: boolean;
}
export interface Question {
  id: string;
  type: "radio" | "checkbox" | "text" | "textarea" | "email" | "url" | "date" | "number" | "refs";
  label: Text;
  hint?: Text;
  link?: { href: string; label: Text };
  placeholder?: Text;
  required?: boolean;
  options?: Option[];
  when?: { id: string; in: string[] };
  autocomplete?: string;
}
export type Service = "vtuber" | "game";
export interface Step {
  id: string;
  title: Text;
  questions: Record<Service, Question[]>;
}

const t = (vi: string, en: string): Text => ({ vi, en });
const same = (s: string): Text => ({ vi: s, en: s });
const price = (p: { vnd: number; usd: number }): Text => ({
  vi: formatPrice(p, "vi"),
  en: formatPrice(p, "en"),
});
const afterDash = (s: string) => s.split(" — ")[1] ?? s;

// Folder mẫu trên Drive, lấy từ form cũ
const FOLDER_EXAMPLE = {
  href: "https://drive.google.com/drive/folders/1mUlIy_cLorIX_0lXNPuZ-JpsWnna2HI5?usp=sharing",
  label: t("Xem folder mẫu", "See an example folder"),
};
const arkit = packages.surcharges.find((s) => s.id === "arkit") as any;
const blendshape = packages.surcharges.find((s) => s.id === "extra_blendshape") as any;

const yesNo: Option[] = [
  { id: "yes", label: t("Có", "Yes") },
  { id: "no", label: t("Không", "No") },
];
const other: Option = { id: "other", label: t("Khác", "Other"), other: true };

// ===== Câu hỏi dùng chung cho 2 dịch vụ =====
const stream: Question = {
  id: "stream",
  type: "radio",
  required: true,
  label: t(
    "Mình có được livestream quá trình làm model trên YouTube không?",
    "May I livestream the making of your model on YouTube?"
  ),
  options: yesNo,
};
const refFiles: Question = {
  id: "files",
  type: "refs",
  label: t("Ảnh tham khảo", "Reference images"),
  hint: t(
    "Tải ảnh lên đây, hoặc dán link folder ở ô bên dưới. Cần ít nhất góc trước và góc ngang.",
    "Upload images here, or paste a folder link below. At least the front and side views are needed."
  ),
  when: { id: "refs", in: ["full", "missing"] },
};
const refLink: Question = {
  id: "refLink",
  type: "url",
  label: t("Link folder thiết kế", "Design folder link"),
  hint: t(
    'Dùng khi có file nặng như .psd. Nhớ mở quyền "Bất kỳ ai có đường liên kết đều xem được".',
    'For heavy files such as .psd. Set sharing to "Anyone with the link can view".'
  ),
  link: FOLDER_EXAMPLE,
  placeholder: same("https://drive.google.com/..."),
  when: { id: "refs", in: ["full", "missing"] },
};
const contact: Question[] = [
  {
    id: "name",
    type: "text",
    required: true,
    label: t("Tên hoặc nickname", "Name or nickname"),
    autocomplete: "nickname",
  },
  { id: "email", type: "email", required: true, label: same("Email"), autocomplete: "email" },
  {
    id: "contact",
    type: "text",
    required: true,
    label: t("Liên lạc qua Discord hoặc Facebook", "Discord or Facebook contact"),
    hint: t(
      "Mình nhắn báo giá và cập nhật tiến độ qua đây.",
      "I'll send the quote and progress updates here."
    ),
    placeholder: t("Discord: tên_của_bạn", "Discord: your_name"),
  },
  {
    id: "pronoun",
    type: "text",
    label: t("Bạn muốn mình xưng hô thế nào?", "How should I address you?"),
    placeholder: t("Ví dụ: bạn, anh, chị, em", "For example: she/her, they/them"),
  },
];
const notes: Question = {
  id: "notes",
  type: "textarea",
  label: t("Ghi chú thêm", "Anything else?"),
};

export const steps: Step[] = [
  // ===== 1. NHU CẦU =====
  {
    id: "need",
    title: t("Nhu cầu", "What you need"),
    questions: {
      vtuber: [
        {
          id: "package",
          type: "radio",
          required: true,
          label: t("Bạn dùng model ở đâu?", "Where will you use the model?"),
          options: packages.packages.map((p) => ({
            id: p.id,
            label: { vi: afterDash(p.name.vi), en: afterDash(p.name.en) },
            note: { vi: `Gói ${p.id}. ${p.tagline.vi}`, en: `Package ${p.id}. ${p.tagline.en}` },
          })),
        },
        {
          id: "level",
          type: "radio",
          required: true,
          label: t("Thiết kế của bạn chi tiết đến đâu?", "How detailed is your design?"),
          options: [
            { id: "basic", label: t("Cơ bản", "Basic") },
            { id: "detail", label: t("Chi tiết", "Detail") },
          ],
        },
        {
          id: "app",
          type: "radio",
          required: true,
          label: t("App livestream bạn sẽ dùng?", "Which streaming app will you use?"),
          options: [
            ...["VNyan", "VSeeFace", "Warudo", "3tene", "Live3D", "Animaze", "VUP"].map((a) => ({
              id: a.toLowerCase(),
              label: same(a),
            })),
            other,
          ],
          when: { id: "package", in: ["A", "C"] },
        },
        {
          id: "anims",
          type: "checkbox",
          label: t("Bạn muốn điều chỉnh animation nào?", "Which animations would you like adjusted?"),
          hint: t("Bỏ trống nếu không cần.", "Leave empty if you don't need any."),
          options: [
            ...packages.animations.items.map((a) => ({
              id: a.id,
              label: a.label,
              note: price(a.price),
            })),
            other,
          ],
          when: { id: "package", in: ANIM_PACKAGES },
        },
        {
          id: "arkit",
          type: "checkbox",
          label: t("Face tracking", "Face tracking"),
          options: [{ id: "yes", label: arkit.label, note: arkit.note }],
          when: { id: "package", in: ARKIT_PACKAGES },
        },
        {
          id: "shapes",
          type: "number",
          label: t("Số blendshape thêm", "Extra blendshapes"),
          hint: {
            vi: `Gói đã có 5 khẩu hình và 4 biểu cảm. Mỗi shape thêm ${formatPrice(blendshape.price, "vi")}.`,
            en: `5 mouth shapes and 4 expressions are included. Each extra shape is ${formatPrice(blendshape.price, "en")}.`,
          },
        },
      ],
      game: [
        {
          id: "client",
          type: "radio",
          required: true,
          label: t("Bạn là?", "You are?"),
          options: packages.gameModel.clientTypes.map((c) => ({
            id: c.id,
            label: c.label,
            note: c.description,
          })),
        },
        {
          id: "engine",
          type: "radio",
          required: true,
          label: t("Game làm bằng engine nào?", "Which engine is the game built in?"),
          options: [
            { id: "unity", label: same("Unity") },
            { id: "unreal", label: same("Unreal") },
            { id: "godot", label: same("Godot") },
            other,
          ],
        },
        {
          id: "release",
          type: "radio",
          required: true,
          label: t("Game dự định phát hành thế nào?", "How will the game be released?"),
          options: [
            { id: "store", label: t("Bán trên Steam/store", "Sold on Steam or a store") },
            { id: "free", label: t("Phát hành miễn phí", "Free release") },
            { id: "internal", label: t("Nội bộ hoặc học tập", "Internal or educational") },
          ],
        },
        {
          id: "camera",
          type: "checkbox",
          required: true,
          label: t("Góc camera trong game?", "Camera angles in the game?"),
          hint: t("Chọn tất cả mục phù hợp.", "Choose all that apply."),
          options: [
            { id: "first", label: t("Góc nhìn thứ nhất", "First person") },
            { id: "third", label: t("Góc nhìn thứ ba", "Third person") },
            { id: "far", label: t("Nhìn từ xa hoặc từ trên xuống", "Far away or top-down") },
            {
              id: "closeup",
              label: t("Có cảnh cận mặt (hội thoại, cutscene)", "Face close-ups (dialogue, cutscenes)"),
            },
          ],
        },
        {
          id: "tris",
          type: "text",
          label: t("Giới hạn số tris?", "Tris limit?"),
          hint: t("Bỏ trống nếu chưa biết, mặc định dưới 100k.", "Leave empty if unsure. The default is under 100k."),
        },
        {
          id: "mouth",
          type: "radio",
          required: true,
          label: t("Nhân vật có cần khẩu hình khi nói không?", "Does the character need mouth shapes for talking?"),
          options: yesNo,
        },
        {
          id: "defaultFace",
          type: "text",
          required: true,
          label: t("Biểu cảm mặc định của nhân vật là gì?", "What is the character's default expression?"),
          when: { id: "mouth", in: ["yes"] },
        },
        {
          id: "expressions",
          type: "textarea",
          required: true,
          label: t("Bạn cần những biểu cảm nào?", "Which expressions do you need?"),
          hint: t(
            "Mô tả khi nào nhân vật dùng biểu cảm đó. Gói đã có 4 biểu cảm, mỗi biểu cảm thêm 50.000đ.",
            "Describe when the character uses each one. 4 are included, each extra one is $2."
          ),
          when: { id: "mouth", in: ["yes"] },
        },
      ],
    },
  },

  // ===== 2. QUYỀN & BẢO MẬT =====
  {
    id: "rights",
    title: t("Bản quyền", "Rights"),
    questions: {
      vtuber: [
        {
          id: "owner",
          type: "radio",
          required: true,
          label: t("Bạn có phải chủ sở hữu hợp lệ của thiết kế này không?", "Are you the rightful owner of this design?"),
          options: [
            { id: "artist", label: t("Có, mình là artist gốc", "Yes, I'm the original artist") },
            {
              id: "bought",
              label: t("Có, mình đã mua quyền sử dụng/thương mại", "Yes, I bought usage/commercial rights"),
            },
            { id: "unsure", label: t("Không chắc, cần kiểm tra lại", "Not sure, I need to check"), block: true },
            other,
          ],
        },
        {
          id: "derivative",
          type: "radio",
          required: true,
          label: t(
            "Artist gốc có cấm chuyển thiết kế sang 3D không?",
            "Does the original artist forbid turning the design into 3D?"
          ),
          options: [
            { id: "allowed", label: t("Không cấm, hoặc đã cho phép", "No, or it's explicitly allowed") },
            { id: "banned", label: t("Có cấm", "Yes, it's forbidden"), block: true },
            { id: "unsure", label: t("Không chắc", "Not sure"), block: true },
          ],
        },
        stream,
        {
          id: "portfolio",
          type: "radio",
          required: true,
          label: t("Mình có được đăng model vào portfolio không?", "May I show the model in my portfolio?"),
          options: [
            { id: "now", label: t("Được, ngay sau khi bàn giao", "Yes, right after delivery") },
            {
              id: "debut",
              label: t(
                "Được, sau khi mình debut hoặc 3 tháng sau bàn giao",
                "Yes, after my debut or 3 months after delivery"
              ),
              note: t("Tùy mốc nào đến trước.", "Whichever comes first."),
            },
            { id: "no", label: t("Không", "No") },
          ],
        },
      ],
      game: [
        {
          id: "owner",
          type: "radio",
          required: true,
          label: t(
            "Bạn có quyền sử dụng thương mại thiết kế nhân vật này không?",
            "Do you have commercial rights to this character design?"
          ),
          options: [
            { id: "artist", label: t("Có, mình hoặc team mình thiết kế", "Yes, my team or I designed it") },
            {
              id: "bought",
              label: t("Có, mình đã mua quyền sử dụng thương mại", "Yes, I bought commercial rights"),
            },
            { id: "unsure", label: t("Không chắc", "Not sure") },
          ],
        },
        {
          id: "ai",
          type: "radio",
          required: true,
          label: t("Thiết kế có được tạo hoặc hỗ trợ bằng AI không?", "Was the design made or assisted by AI?"),
          hint: t(
            "Không ảnh hưởng việc nhận đơn. Bên bạn tự chịu trách nhiệm về quyền sử dụng thiết kế gốc.",
            "This doesn't affect acceptance. You're responsible for the rights to the original design."
          ),
          options: yesNo,
        },
        stream,
        {
          id: "portfolio",
          type: "radio",
          required: true,
          label: t("Mình có được đăng model vào portfolio không?", "May I show the model in my portfolio?"),
          options: [
            { id: "now", label: t("Được, ngay sau khi bàn giao", "Yes, right after delivery") },
            {
              id: "announce",
              label: t("Được, sau khi game công bố nhân vật", "Yes, once the game announces the character"),
            },
            { id: "3months", label: t("Được, 3 tháng sau khi bàn giao", "Yes, 3 months after delivery") },
            { id: "no", label: t("Không, giữ bí mật hoàn toàn", "No, keep it fully confidential") },
          ],
        },
      ],
    },
  },

  // ===== 3. HÌNH THAM KHẢO =====
  {
    id: "refs",
    title: t("Hình tham khảo", "References"),
    questions: {
      vtuber: [
        {
          id: "refs",
          type: "radio",
          required: true,
          label: t("Bạn đã có đủ hình tham khảo chưa?", "Do you have all the reference images?"),
          options: [
            {
              id: "full",
              label: t("Đủ góc trước, ngang, sau và ảnh chi tiết", "Front, side, back and detail shots"),
            },
            {
              id: "missing",
              label: t("Thiếu góc phía sau", "Missing the back view"),
              note: t("Phụ phí 15% giá gói.", "15% of the package price is added."),
            },
            { id: "none", label: t("Chưa có hoặc chưa đầy đủ", "Not yet, or incomplete"), block: true },
          ],
        },
        refFiles,
        refLink,
        notes,
      ],
      game: [
        {
          id: "refs",
          type: "radio",
          required: true,
          label: t("Bạn đã có thiết kế nhân vật chưa?", "Do you have a character design?"),
          options: [
            { id: "full", label: t("Có, đủ góc trước, ngang, sau", "Yes, front, side and back") },
            {
              id: "missing",
              label: t("Có nhưng thiếu một số góc", "Yes, but some views are missing"),
              note: t(
                "Phụ phí 15%, mình tự thiết kế phần thiếu.",
                "15% is added, I'll design the missing parts."
              ),
            },
            { id: "none", label: t("Chưa có", "Not yet"), block: true },
          ],
        },
        refFiles,
        refLink,
        notes,
      ],
    },
  },

  // ===== 4. LIÊN LẠC =====
  {
    id: "contact",
    title: t("Liên lạc", "Contact"),
    questions: {
      vtuber: contact,
      game: [
        ...contact,
        {
          id: "deadline",
          type: "date",
          required: true,
          label: t("Deadline mong muốn?", "Desired deadline?"),
          hint: t("Thời gian thông thường khoảng 3 tuần.", "Typical turnaround is about 3 weeks."),
        },
        {
          id: "more",
          type: "radio",
          required: true,
          label: t("Bạn có dự định đặt thêm nhân vật khác không?", "Do you plan to order more characters?"),
          options: [
            { id: "yes", label: t("Có", "Yes") },
            { id: "unknown", label: t("Chưa biết", "Not sure yet") },
            { id: "no", label: t("Không", "No") },
          ],
        },
      ],
    },
  },
];
