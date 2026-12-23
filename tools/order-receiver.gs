/**
 * NHẬN ĐƠN COMMISSION TỪ WEB  →  Google Sheet + Drive + email báo
 *
 * CÀI ĐẶT (làm 1 lần, khoảng 5 phút):
 *   1. Tạo một Google Sheet mới, ví dụ "Mirra - Đơn commission".
 *   2. Trong Sheet: Tiện ích mở rộng > Apps Script. Xóa code có sẵn, dán toàn
 *      bộ file này vào rồi lưu.
 *   3. Chọn hàm "setup" ở thanh trên, bấm Chạy và cấp quyền. Hàm này tạo sẵn
 *      folder Drive "Mirra - Ref khách gửi" và gửi bạn một email thử.
 *   4. Triển khai > Tùy chọn triển khai mới > loại "Ứng dụng web":
 *        - Thực thi dưới dạng: Tôi
 *        - Ai có quyền truy cập: Bất kỳ ai
 *   5. Copy URL kết thúc bằng /exec, dán vào "orderEndpoint" trong
 *      content/config.json rồi build lại web.
 *
 * SỬA CODE NÀY VỀ SAU: Triển khai > Quản lý các tùy chọn triển khai > bút chì >
 * Phiên bản mới. (Tạo triển khai mới sẽ ra URL khác, web sẽ không gửi được.)
 */

// Cột trong Sheet: [id câu hỏi ở src/lib/booking.ts, tên cột].
var COLUMNS = {
  vtuber: [
    ["package", "Gói"], ["level", "Mức độ"], ["app", "App livestream"],
    ["anims", "Animation"], ["arkit", "ARKit"], ["shapes", "Shape thêm"],
    ["owner", "Quyền sở hữu"], ["derivative", "Cấm chuyển 3D?"],
    ["stream", "Livestream?"], ["portfolio", "Portfolio?"],
    ["refs", "Tình trạng ref"], ["refLink", "Link ref"], ["notes", "Ghi chú"],
  ],
  game: [
    ["client", "Loại khách"], ["engine", "Engine"], ["release", "Phát hành"],
    ["camera", "Camera"], ["tris", "Giới hạn tris"], ["mouth", "Khẩu hình?"],
    ["defaultFace", "Biểu cảm mặc định"], ["expressions", "Biểu cảm cần"],
    ["owner", "Quyền thương mại"], ["ai", "Có dùng AI?"],
    ["stream", "Livestream?"], ["portfolio", "Portfolio?"],
    ["refs", "Tình trạng thiết kế"], ["refLink", "Link thiết kế"], ["notes", "Ghi chú"],
    ["deadline", "Deadline"], ["more", "Đặt thêm?"],
  ],
};
var COMMON = [["name", "Tên"], ["email", "Email"], ["contact", "Liên lạc"], ["pronoun", "Xưng hô"]];
var TAB = { vtuber: "VTuber & VRChat", game: "Model Game" };
var FOLDER_NAME = "Mirra - Ref khách gửi";
// Email nhận báo đơn thêm, ngoài email chủ script. Nhiều email thì cách nhau bằng dấu phẩy.
// CHỈ điền trong Apps Script. Để trống ở file này, vì file nằm trong repo GitHub.
var EXTRA_EMAILS = "";

var MAX_FILES = 10;
var MAX_FILE_BYTES = 10 * 1024 * 1024;
var MAX_TOTAL_BYTES = 25 * 1024 * 1024;
var MAX_ORDERS_PER_HOUR = 30; // chặn spam làm đầy Drive
var IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function recipients_() {
  return [Session.getEffectiveUser().getEmail(), EXTRA_EMAILS].filter(String).join(",");
}

function setup() {
  rootFolder_();
  MailApp.sendEmail(
    recipients_(),
    "Mirra Web: nhận đơn đã sẵn sàng",
    "Email này báo rằng script đã được cấp đủ quyền. Bước tiếp theo: triển khai Ứng dụng web."
  );
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var order = JSON.parse(e.postData.contents);
    validate_(order);

    lock.waitLock(30000);
    var cache = CacheService.getScriptCache();

    // Khách bấm gửi lại do mạng chập chờn → trả mã đơn cũ, không ghi trùng
    var done = cache.get("req-" + order.requestId);
    if (done) return json_({ ok: true, id: done });

    var hourKey = "count-" + Math.floor(Date.now() / 3600000);
    var count = Number(cache.get(hourKey) || 0);
    if (count >= MAX_ORDERS_PER_HOUR) throw new Error("rate_limited");
    cache.put(hourKey, String(count + 1), 3600);

    var id = newId_();
    var folderUrl = saveFiles_(id, order);
    addRow_(id, order, folderUrl);
    cache.put("req-" + order.requestId, id, 21600);

    // Đơn đã nằm trong Sheet; email lỗi (hết quota) cũng không làm hỏng đơn
    try {
      notify_(id, order, folderUrl);
    } catch (mailError) {
      console.error(mailError);
    }
    return json_({ ok: true, id: id });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

// Không tin dữ liệu từ trình duyệt: kiểm tra lại toàn bộ
function validate_(o) {
  if (!COLUMNS[o.service]) throw new Error("bad_service");
  if (!/^[\w-]{8,64}$/.test(o.requestId || "")) throw new Error("bad_request_id");
  if (o.website) throw new Error("spam"); // ô bẫy, người thật không thấy
  var a = o.answers || {};
  if (!a.name || !a.contact) throw new Error("missing_contact");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email || "")) throw new Error("bad_email");
  var files = o.files || [];
  if (files.length > MAX_FILES) throw new Error("too_many_files");
  var total = 0;
  files.forEach(function (f) {
    if (!IMAGE_TYPES[f.type]) throw new Error("bad_file_type");
    var bytes = (String(f.data).length * 3) / 4;
    if (bytes > MAX_FILE_BYTES) throw new Error("file_too_big");
    total += bytes;
  });
  if (total > MAX_TOTAL_BYTES) throw new Error("files_too_big");
}

function newId_() {
  var day = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyMMdd");
  return "MR-" + day + "-" + Utilities.getUuid().slice(0, 4).toUpperCase();
}

function rootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("FOLDER_ID");
  if (id) return DriveApp.getFolderById(id);
  var folder = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty("FOLDER_ID", folder.getId());
  return folder;
}

function saveFiles_(id, order) {
  var files = order.files || [];
  if (!files.length) return "";
  var folder = rootFolder_().createFolder(id + " " + clean_(order.answers.name, 40));
  files.forEach(function (f, i) {
    var name = (i + 1) + "-" + String(f.slot).replace(/[^\w-]/g, "").slice(0, 20) + "." + IMAGE_TYPES[f.type];
    folder.createFile(Utilities.newBlob(Utilities.base64Decode(f.data), f.type, name));
  });
  return folder.getUrl();
}

function clean_(v, max) {
  return String(v == null ? "" : v).slice(0, max || 3000);
}
// Chữ bắt đầu bằng = + - @ sẽ bị Sheet hiểu là công thức → thêm ' phía trước
function cell_(v) {
  var s = clean_(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

// Đơn tiếng Anh vào tab riêng, ví dụ "Model Game (EN)". Tab tự tạo khi có đơn đầu tiên.
function tabName_(order) {
  return TAB[order.service] + (order.locale === "en" ? " (EN)" : "");
}

function addRow_(id, order, folderUrl) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var columns = COMMON.concat(COLUMNS[order.service]);
  var sheet = book.getSheetByName(tabName_(order));
  if (!sheet) {
    sheet = book.insertSheet(tabName_(order));
    var names = columns.map(function (c) { return c[1]; });
    sheet.appendRow(["Mã đơn", "Thời gian", "Trạng thái", "Tạm tính", "Folder ảnh"].concat(names, ["Ngôn ngữ"]));
    sheet.setFrozenRows(1);
  }
  var answers = columns.map(function (c) { return cell_(order.answers[c[0]]); });
  sheet.appendRow(
    [id, new Date(), "Mới", cell_(order.estimate), folderUrl].concat(answers, [order.locale === "en" ? "en" : "vi"])
  );
}

function notify_(id, order, folderUrl) {
  var a = order.answers;
  var body = COMMON.concat(COLUMNS[order.service])
    .filter(function (c) { return a[c[0]]; })
    .map(function (c) { return c[1] + ": " + clean_(a[c[0]]); });
  if (order.estimate) body.unshift("Tạm tính: " + clean_(order.estimate, 60), "");
  body.push("", "Ảnh ref: " + (folderUrl || "khách dán link"));
  body.push("Sheet: " + SpreadsheetApp.getActiveSpreadsheet().getUrl());
  MailApp.sendEmail({
    to: recipients_(),
    replyTo: a.email, // bấm Trả lời là gửi thẳng cho khách
    subject: "[" + id + "] Đơn " + tabName_(order) + " từ " + clean_(a.name, 60).replace(/[\r\n]/g, " "),
    body: body.join("\n"),
  });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
