# Accessibility (a11y) Reference — WCAG 2.2

> Tiêu chuẩn khả năng tiếp cận — áp dụng cho mọi giao diện web/mobile.
> Đọc khi: build UI mới, audit accessibility, compliance với WCAG, government projects.

---

## MỤC LỤC

1. [Tại sao Accessibility quan trọng?](#1-tại-sao-accessibility-quan-trọng)
2. [WCAG 2.2 — Cấp độ và nguyên tắc](#2-wcag-22--cấp-độ-và-nguyên-tắc)
3. [Semantic HTML — Nền tảng](#3-semantic-html--nền-tảng)
4. [ARIA — Khi HTML không đủ](#4-aria--khi-html-không-đủ)
5. [Keyboard Navigation](#5-keyboard-navigation)
6. [Color & Contrast](#6-color--contrast)
7. [Forms & Error Handling](#7-forms--error-handling)
8. [Images & Media](#8-images--media)
9. [Motion & Animation](#9-motion--animation)
10. [Testing Accessibility](#10-testing-accessibility)
11. [Accessibility Checklist](#11-accessibility-checklist)

---

## 1. TẠI SAO ACCESSIBILITY QUAN TRỌNG?

```
📊 Số liệu thực tế:
  - 16% dân số thế giới có dạng khuyết tật nào đó (WHO)
  - 7-10% bị mù màu
  - Hàng triệu người dùng phụ thuộc vào screen reader, keyboard-only, voice control

💼 Business case:
  - SEO: semantic HTML cải thiện search ranking
  - Legal: nhiều quốc gia bắt buộc a11y (ADA - Mỹ, EN 301 549 - EU, EAA 2025)
  - UX: a11y tốt → UX tốt cho MỌI người (elderly, situational disability...)
  - Market: không exclude 1 tỷ người có khuyết tật

⚖️ Legal risk:
  - Domino's Pizza bị kiện và thua vì app không accessible (US Supreme Court 2019)
  - EU EAA (European Accessibility Act) bắt buộc từ 06/2025 cho private sector
```

---

## 2. WCAG 2.2 — CẤP ĐỘ VÀ NGUYÊN TẮC

### 4 nguyên tắc POUR

| Nguyên tắc | Mô tả |
|-----------|-------|
| **P**erceivable | Thông tin và UI phải có thể cảm nhận được |
| **O**perable | UI và navigation phải có thể thao tác được |
| **U**nderstandable | Thông tin và UI phải dễ hiểu |
| **R**obust | Content phải đủ mạnh để nhiều loại AT (Assistive Technology) đọc được |

### Cấp độ compliance

| Cấp độ | Yêu cầu | Khi nào |
|-------|---------|---------|
| **A** | Tối thiểu — phải đạt | Bắt buộc mọi dự án |
| **AA** | Chuẩn web — nên đạt | Mục tiêu cho sản phẩm thương mại |
| **AAA** | Cao nhất | Government, healthcare, education |

> **Mục tiêu mặc định của Lifetex Engineering**: Đạt **WCAG 2.2 Level AA**

---

## 3. SEMANTIC HTML — NỀN TẢNG

Đây là bước quan trọng nhất. Dùng HTML đúng element:

```tsx
// ❌ SAI — div/span cho mọi thứ
<div onClick={handleLogin} className="btn">Đăng nhập</div>
<div className="heading">Tiêu đề trang</div>
<div className="nav">
  <div onClick={() => navigate("/")}>Trang chủ</div>
</div>

// ✅ ĐÚNG — HTML elements đúng ngữ nghĩa
<button onClick={handleLogin} type="button">Đăng nhập</button>
<h1>Tiêu đề trang</h1>
<nav aria-label="Main navigation">
  <a href="/">Trang chủ</a>
</nav>

// ✅ Cấu trúc page chuẩn
<body>
  <a href="#main-content" className="skip-link">Bỏ qua để đến nội dung chính</a>

  <header role="banner">
    <nav aria-label="Main navigation">...</nav>
  </header>

  <main id="main-content">
    <h1>Page Title</h1>
    <section aria-labelledby="section-heading">
      <h2 id="section-heading">Section Title</h2>
      ...
    </section>
  </main>

  <aside aria-label="Related information">...</aside>

  <footer role="contentinfo">...</footer>
</body>
```

### Heading hierarchy — bắt buộc

```tsx
// ❌ SAI — skip heading levels
<h1>Trang chủ</h1>
<h3>Danh sách sản phẩm</h3>  // bỏ h2!
<h5>Sản phẩm A</h5>           // bỏ h4!

// ✅ ĐÚNG — hierarchy liên tục
<h1>Trang chủ</h1>
<h2>Danh sách sản phẩm</h2>
<h3>Sản phẩm A</h3>
<h3>Sản phẩm B</h3>
<h2>Bài viết nổi bật</h2>

// Rule: Mỗi page chỉ có 1 <h1> — là tên/mục đích chính của page
```

---

## 4. ARIA — KHI HTML KHÔNG ĐỦ

ARIA (Accessible Rich Internet Applications) — **chỉ dùng khi HTML thuần không đủ**:

```tsx
// ✅ ARIA cho custom components

// Dialog/Modal
<div
  role="dialog"
  aria-modal="true"
  aria-labelledby="dialog-title"
  aria-describedby="dialog-description"
>
  <h2 id="dialog-title">Xác nhận xóa</h2>
  <p id="dialog-description">Hành động này không thể hoàn tác.</p>
  ...
</div>

// Loading state
<button aria-busy={isLoading} disabled={isLoading}>
  {isLoading ? "Đang xử lý..." : "Lưu"}
</button>

// Expandable section
<button
  aria-expanded={isOpen}
  aria-controls="menu-content"
  onClick={() => setIsOpen(!isOpen)}
>
  Menu
</button>
<div id="menu-content" hidden={!isOpen}>...</div>

// Live region — thông báo dynamic content cho screen reader
<div aria-live="polite" aria-atomic="true">
  {statusMessage}  {/* Screen reader đọc khi content thay đổi */}
</div>

// Một số aria-live common patterns:
// aria-live="polite"  — đọc khi user dừng tương tác (toast notification)
// aria-live="assertive" — đọc ngay lập tức (critical error)
// role="status"       — tương đương aria-live="polite"
// role="alert"        — tương đương aria-live="assertive"
```

### Nguyên tắc ARIA

```
1. Dùng HTML native trước — button không cần aria-role="button"
2. Không thêm ARIA vào element đã có ngữ nghĩa — input không cần aria-required nếu đã có required attribute
3. Interactive elements phải interactive — nếu có click handler thì phải focusable
4. ARIA label phải mô tả action, không phải appearance
```

---

## 5. KEYBOARD NAVIGATION

**Mọi tính năng đều phải dùng được bằng bàn phím:**

```tsx
// ✅ Focus management trong Modal — trap focus bên trong
function Modal({ isOpen, onClose, children }: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Focus vào modal khi mở
    modalRef.current?.focus();

    // Trap focus: Tab và Shift+Tab chỉ di chuyển trong modal
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();

      if (e.key === "Tab") {
        const focusable = modalRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusable?.[0] as HTMLElement;
        const last  = focusable?.[focusable.length - 1] as HTMLElement;

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div ref={modalRef} role="dialog" aria-modal="true" tabIndex={-1}>
      {children}
    </div>
  );
}

// ✅ Skip link — cho phép keyboard user bỏ qua navigation
// Đặt ở đầu page, visible khi focus
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  z-index: 9999;

  &:focus {
    top: 0;  /* Hiện ra khi focus */
  }
}
```

### Focus visible — bắt buộc

```css
/* ✅ Không bao giờ xóa focus ring hoàn toàn */

/* ❌ SAI */
*:focus { outline: none; }
button:focus { outline: 0; }

/* ✅ ĐÚNG — custom focus style đẹp hơn nhưng vẫn visible */
*:focus-visible {
  outline: 2px solid var(--color-brand-500);
  outline-offset: 2px;
  border-radius: 4px;
}

/* Cho phép hide focus khi dùng chuột (chỉ show khi keyboard) */
*:focus:not(:focus-visible) {
  outline: none;  /* OK — chỉ ảnh hưởng mouse users */
}
```

---

## 6. COLOR & CONTRAST

### Contrast ratio requirements (WCAG 2.2 AA)

| Loại text | Contrast ratio tối thiểu |
|----------|------------------------|
| Text bình thường (< 18pt) | **4.5:1** |
| Text lớn (≥ 18pt hoặc 14pt bold) | **3:1** |
| UI components (border, icon) | **3:1** |
| Placeholder text | **4.5:1** (không giảm) |
| Disabled elements | Không yêu cầu |

```bash
# Tools kiểm tra contrast:
# 1. WebAIM Contrast Checker: https://webaim.org/resources/contrastchecker/
# 2. Chrome DevTools: Inspect element → chọn color → xem Aa ratio
# 3. Figma plugin: Able hoặc Contrast
# 4. CLI: npx @accessibility-checker/core
```

### Không dùng màu đơn thuần để truyền thông tin

```tsx
// ❌ SAI — chỉ dùng màu để phân biệt
<span style={{ color: "red" }}>Lỗi</span>
<span style={{ color: "green" }}>Thành công</span>

// ✅ ĐÚNG — màu + icon + text
<span role="alert" style={{ color: "var(--color-error-600)" }}>
  <ErrorIcon aria-hidden="true" />
  Lỗi: Email không hợp lệ
</span>

<span style={{ color: "var(--color-success-600)" }}>
  <CheckIcon aria-hidden="true" />
  Lưu thành công
</span>
```

---

## 7. FORMS & ERROR HANDLING

```tsx
// ✅ Form chuẩn accessibility
function LoginForm() {
  const { register, formState: { errors } } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
  });

  return (
    <form noValidate aria-label="Đăng nhập">
      {/* Thông báo lỗi tổng hợp — screen reader đọc đầu tiên */}
      {Object.keys(errors).length > 0 && (
        <div role="alert" aria-live="assertive">
          <p>Vui lòng sửa {Object.keys(errors).length} lỗi bên dưới:</p>
          <ul>
            {Object.entries(errors).map(([field, error]) => (
              <li key={field}>
                <a href={`#${field}`}>{error?.message}</a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Input với label đúng cách */}
      <div>
        <label htmlFor="email">
          Email
          <span aria-hidden="true"> *</span>
          <span className="sr-only"> (bắt buộc)</span>
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          aria-required="true"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : "email-hint"}
          {...register("email")}
        />
        {/* Hint text */}
        <p id="email-hint" className="hint">Ví dụ: ten@email.com</p>
        {/* Error message */}
        {errors.email && (
          <p id="email-error" role="alert" className="error">
            {errors.email.message}
          </p>
        )}
      </div>

      <button type="submit">Đăng nhập</button>
    </form>
  );
}
```

---

## 8. IMAGES & MEDIA

```tsx
// ✅ Images — alt text đúng cách
// Ảnh có nội dung — mô tả ý nghĩa, không phải appearance
<img src="/order-success.png" alt="Đơn hàng #1234 đã được xác nhận" />

// Ảnh trang trí — alt="" để screen reader bỏ qua
<img src="/decoration.svg" alt="" aria-hidden="true" />

// Icon button — phải có accessible name
<button aria-label="Xóa đơn hàng #1234">
  <TrashIcon aria-hidden="true" />
</button>

// ✅ Video — bắt buộc có captions
<video controls>
  <source src="/tutorial.mp4" type="video/mp4" />
  <track kind="captions" src="/captions-vi.vtt" srclang="vi" label="Tiếng Việt" default />
</video>

// ✅ Audio — transcript hoặc captions
<audio controls aria-describedby="audio-transcript">
  <source src="/announcement.mp3" type="audio/mpeg" />
</audio>
<div id="audio-transcript">
  <h3>Nội dung thông báo</h3>
  <p>[transcript text here]</p>
</div>
```

---

## 9. MOTION & ANIMATION

```css
/* ✅ Tôn trọng prefers-reduced-motion */
@media (prefers-reduced-motion: reduce) {
  /* Tắt animation cho users cần reduce motion */
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}

/* Hoặc implement trong JS */
```

```tsx
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Framer Motion
<motion.div
  animate={{ opacity: 1 }}
  transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
/>

// WCAG 2.2 — nội dung không được tự động di chuyển quá 5 giây
// trừ khi user có thể pause, stop, hoặc hide
```

---

## 10. TESTING ACCESSIBILITY

### Automated Testing

```bash
# axe-core — phát hiện ~57% lỗi a11y tự động
pnpm add -D @axe-core/playwright axe-core

# Playwright + axe
test("Page không có a11y violations", async ({ page }) => {
  await page.goto("/dashboard");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

# VS Code extension: axe Accessibility Linter (realtime check)
# Chrome extension: axe DevTools
# Browser DevTools: Lighthouse → Accessibility score
```

### Manual Testing (bắt buộc làm ít nhất 1 lần)

```
1. Keyboard-only test:
   - Tab qua toàn bộ trang — tất cả interactive elements focusable không?
   - Enter/Space kích hoạt buttons không?
   - Escape đóng modals không?
   - Không có "keyboard trap" không?

2. Screen reader test:
   - macOS: VoiceOver (CMD+F5)
   - Windows: NVDA (free) hoặc JAWS
   - iOS: VoiceOver (Settings > Accessibility)
   - Android: TalkBack
   Test: Mở trang và "đọc" bằng screen reader — thông tin đủ không?

3. Zoom test:
   - Browser zoom đến 200% — layout có bị vỡ không?
   - Text vẫn readable không?

4. Contrast check:
   - Dùng Chrome DevTools hoặc axe để check ratio
```

---

## 11. ACCESSIBILITY CHECKLIST

```
✅ Semantic HTML
  - [ ] Mỗi page có đúng 1 <h1>
  - [ ] Heading hierarchy liên tục (h1 → h2 → h3)
  - [ ] Dùng <nav>, <main>, <header>, <footer> đúng cách
  - [ ] Skip link ở đầu page
  - [ ] Buttons là <button>, links là <a href>

✅ ARIA & Labels
  - [ ] Mọi form input có <label> liên kết (htmlFor)
  - [ ] Error messages có aria-describedby + role="alert"
  - [ ] Dialog/modal có role="dialog" + aria-modal
  - [ ] Icon buttons có aria-label

✅ Keyboard
  - [ ] Tab qua toàn trang không bị trap (trừ modal intentional)
  - [ ] Focus visible ở mọi interactive element
  - [ ] Không có outline: none mà không thay thế
  - [ ] Modal có focus trap + Escape để đóng

✅ Color & Visual
  - [ ] Text contrast ≥ 4.5:1 (normal), ≥ 3:1 (large)
  - [ ] UI components contrast ≥ 3:1
  - [ ] Không dùng màu đơn thuần để truyền thông tin

✅ Media
  - [ ] Mọi ảnh có alt text (hoặc alt="" nếu decoration)
  - [ ] Video có captions
  - [ ] Audio có transcript

✅ Motion
  - [ ] prefers-reduced-motion được tôn trọng
  - [ ] Auto-play content không quá 5 giây

✅ Testing
  - [ ] axe automated test pass (0 violations)
  - [ ] Manual keyboard navigation test
  - [ ] Lighthouse Accessibility score ≥ 90
```
