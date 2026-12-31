"""Tests for flexible external outline parsing, prompt templates, and /from-outline creation."""

from fakes import HEADERS

from writer.domain.custom_outline import (
    _extract_article_from_markdown,
    _split_markdown_by_sections,
    extract_prompt_signals,
    parse_outline_text,
)


def test_extract_article_from_direct_prompt_markdown():
    md = """```markdown
# Hộp carton 3 lớp có sẵn tại Hupuna

Mở bài giới thiệu hộp carton 3 lớp.

## Bảng kích thước và giá hộp carton 3 lớp
Chi tiết bảng kích thước phổ biến.

### Kích thước hộp nắp đối
Size 10x10x10cm đến 40x30x20cm.

## Câu hỏi thường gặp
### Hộp 3 lớp chịu được mấy kg?
Phù hợp hàng từ 1 đến 15kg.
```"""
    h1, intro, sections, faq = _extract_article_from_markdown(md, "hộp carton 3 lớp")
    assert h1 == "Hộp carton 3 lớp có sẵn tại Hupuna"
    assert "Mở bài giới thiệu" in intro
    assert [(s["level"], s["heading"]) for s in sections] == [
        (2, "Bảng kích thước và giá hộp carton 3 lớp"),
        (3, "Kích thước hộp nắp đối"),
    ]
    assert faq == [{"question": "Hộp 3 lớp chịu được mấy kg?", "answer": "Phù hợp hàng từ 1 đến 15kg."}]

    linked_md = "# Băng dính\n\nMở bài.\n\n## Phân loại\nXem [băng dính hàng dễ vỡ](https://hupuna.com/bang-dinh-hang-de-vo/) tại kho."
    _, _, linked_secs, _ = _extract_article_from_markdown(linked_md, "băng dính")
    assert "https://hupuna.com" not in linked_secs[0]["text"]
    assert "băng dính hàng dễ vỡ" in linked_secs[0]["text"]


def test_parse_labeled_outline_with_word_counts_and_faq():
    raw = """
    Title: Hộp carton 3 lớp: Bảng giá và cách chọn
    H1: Hộp carton 3 lớp có sẵn tại Hupuna
    Sapo: Tổng hợp kích thước và hướng dẫn chọn hộp carton 3 lớp.
    H2: Bảng kích thước và giá hộp carton 3 lớp (200–250 từ)
    - Liệt kê các size nắp đối phổ biến
    - Ghi chú giá tham khảo theo số lượng
    H3: Kích thước hộp nắp đối 3 lớp
    150-200 từ
    - Size 10x10x10cm, 20x15x10cm
    H3: Kích thước hộp nắp gài 3 lớp (120 từ)
    H2: Câu hỏi thường gặp
    - Hộp 3 lớp chịu được bao nhiêu kg?
    - Có nhận in logo số lượng ít không?
    """
    parsed = parse_outline_text(raw, "hộp carton 3 lớp", 1200)
    assert parsed["h1"] == "Hộp carton 3 lớp có sẵn tại Hupuna"
    assert parsed["titles"][0] == "Hộp carton 3 lớp: Bảng giá và cách chọn"
    assert parsed["slug"] == "hop-carton-3-lop"
    assert [s["heading"] for s in parsed["sections"]] == [
        "Bảng kích thước và giá hộp carton 3 lớp",
        "Kích thước hộp nắp đối 3 lớp",
        "Kích thước hộp nắp gài 3 lớp",
    ]
    assert [s["level"] for s in parsed["sections"]] == [2, 3, 3]
    assert parsed["sections"][0]["targetWords"] == 220
    assert parsed["sections"][1]["targetWords"] == 180
    assert parsed["sections"][2]["targetWords"] == 120
    assert parsed["sections"][0]["mustCover"] == [
        "Liệt kê các size nắp đối phổ biến",
        "Ghi chú giá tham khảo theo số lượng",
    ]
    assert parsed["faq"] == [
        "Hộp 3 lớp chịu được bao nhiêu kg?",
        "Có nhận in logo số lượng ít không?",
    ]


def test_parse_brief_separates_internal_link_and_ratio_meta_sections():
    raw = """
    Outline SEO: Hộp carton 3 lớp (tối ưu lại)
    H1: Hộp carton 3 lớp
    H2: Bảng kích thước và giá hộp carton 3 lớp tại Hupuna
    Tập trung giải quyết nhu cầu tham khảo giá.
    • Giới thiệu sự đa dạng về kích thước hộp có sẵn.
    • Bảng giá các mẫu hộp tiêu biểu.
    H2: Mua hộp carton 3 lớp có sẵn tại Hupuna
    III. Tỷ trọng nội dung
    Đặc điểm, lợi ích và thông số kỹ thuật
    15%
    Quy cách sản phẩm
    15%
    IV. Chiến lược Internal Link
    Anchor text | Vị trí chèn | Trang đích
    Hộp carton | Sapo | Danh mục cha
    Hộp carton nắp đối | Bảng giá | Danh mục nắp đối
    """
    parsed = parse_outline_text(raw, "hộp carton 3 lớp", 1300)
    assert [s["heading"] for s in parsed["sections"]] == [
        "Bảng kích thước và giá hộp carton 3 lớp tại Hupuna",
        "Mua hộp carton 3 lớp có sẵn tại Hupuna",
    ]
    assert parsed["sections"][0]["angle"] == "Tập trung giải quyết nhu cầu tham khảo giá."
    assert "Chiến lược Internal Link" in parsed["briefNoteTitles"]
    assert "Tỷ trọng nội dung" in parsed["briefNoteTitles"]
    assert "Hộp carton nắp đối" in parsed["briefNotes"]


def test_parse_bold_headings_and_word_hint_notes_cleanly():
    raw = """
    **Title SEO: Băng dính đóng gói giá xưởng**
    **H1: Băng dính**
    **H2: Bảng giá băng dính các loại tại Hupuna ** (180 từ)
    **H2: Các loại băng dính đóng gói tại Hupuna (40 từ dẫn)**
    **H3: Băng dính trắng trong, vàng đục và vàng chanh (140 từ)**
    """
    parsed = parse_outline_text(raw, "Băng dính", 1400)
    assert parsed["titles"][0] == "Băng dính đóng gói giá xưởng"
    assert parsed["h1"] == "Băng dính"
    assert [s["heading"] for s in parsed["sections"]] == [
        "Bảng giá băng dính các loại tại Hupuna",
        "Các loại băng dính đóng gói tại Hupuna",
        "Băng dính trắng trong, vàng đục và vàng chanh",
    ]
    assert [s["targetWords"] for s in parsed["sections"]] == [180, 40, 140]


def test_extract_prompt_signals_parses_keywords_and_internal_links():
    prompt = """
    ### 3. Yêu cầu tối ưu từ khóa
    **Keyword chính:** Băng dính.
    **Keyword phụ:** Băng keo, cuộn băng dính, băng dính đóng hàng, giá băng dính.
    **Semantic Keywords:** Màng OPP, màng BOPP, keo Acrylic, độ bám dính, micron.
    **Long-tail Keywords:** Băng dính đóng hàng giá tốt, băng dính in logo theo yêu cầu.
    **LSI/Related Keywords:** Thùng carton, hộp carton, màng PE.

    ### 7. Yêu cầu Internal Link
    Chèn internal link tự nhiên đến các trang liên quan:
    - Băng dính trắng trong.
    - Băng dính vàng đục.
    - Dụng cụ cắt băng dính.
    - Thùng carton.

    Ưu tiên liên kết đến trang sản phẩm có liên quan trực tiếp.

    ### 8. Yêu cầu chuyển đổi
    - CTA rõ ràng.
    """
    sig = extract_prompt_signals(prompt)
    assert "Băng keo" in sig["secondary"]
    assert "băng dính đóng hàng" in sig["secondary"]
    assert "Băng dính đóng hàng giá tốt" in sig["secondary"]
    assert "Màng OPP" in sig["semantic"]
    assert "Thùng carton" in sig["semantic"]
    assert sig["internal_link_hints"] == [
        "Băng dính trắng trong",
        "Băng dính vàng đục",
        "Dụng cụ cắt băng dính",
        "Thùng carton",
    ]


def test_custom_prompt_placed_last_and_auto_write_untouched(store, be, llm):
    from writer.services.draft_service import DraftService

    svc = DraftService(store, be, llm)
    doc = {
        "outline": {"reader": "", "articleGoal": "", "sections": []},
        "brief": {"hasContactChannel": False, "lockedHeadings": [], "keywordSet": {}},
    }
    auto_article = {
        "id": 1, "focus_keyword": "hộp carton", "secondary": [], "questions": [],
        "intent": "commercial", "intents": ["commercial"], "intent_layout": "blocks",
        "page_type": "blog", "notes": "", "facts": "", "style": {}, "custom_prompt": "",
    }
    auto_cached = svc._cached(auto_article, doc)
    assert not any("<yeu_cau_prompt_rieng>" in b for b in auto_cached)

    custom_article = {**auto_article, "custom_prompt": "Viết theo phong cách danh mục sản phẩm.", "custom_prompt_mode": "strict"}
    custom_cached = svc._cached(custom_article, doc)
    assert "<yeu_cau_prompt_rieng>" in custom_cached[-1]
    assert "MỨC ƯU TIÊN CAO NHẤT" in custom_cached[-1]


def test_parse_markdown_and_plain_lines_outlines():
    md = """
    # Kinh nghiệm chọn màng PE quấn pallet
    ## Màng PE quấn pallet là gì?
    - Chất liệu LLDPE co giãn
    ## Cách chọn độ dày màng PE
    ### Hàng nhẹ dưới 500kg
    ### Hàng nặng trên 500kg
    """
    parsed = parse_outline_text(md, "màng PE quấn pallet", 1400)
    assert parsed["h1"] == "Kinh nghiệm chọn màng PE quấn pallet"
    assert [(s["level"], s["heading"]) for s in parsed["sections"]] == [
        (2, "Màng PE quấn pallet là gì?"),
        (2, "Cách chọn độ dày màng PE"),
        (3, "Hàng nhẹ dưới 500kg"),
        (3, "Hàng nặng trên 500kg"),
    ]
    assert sum(s["targetWords"] for s in parsed["sections"]) >= 1200

    # Plain lines without any markup also parse cleanly as H2 sections
    plain = parse_outline_text("Đặc điểm túi chống sốc\nCác khổ phổ biến\nCách chọn theo hàng hóa", "túi chống sốc", 1000)
    assert len(plain["sections"]) == 3
    assert all(s["level"] == 2 for s in plain["sections"])


def test_split_markdown_by_sections_maps_headings_and_faq():
    sections = [
        {"heading": "Đặc điểm hộp carton", "level": 2},
        {"heading": "Cách chọn sóng phù hợp", "level": 2},
    ]
    md = """# Hộp carton 3 lớp

Mở bài ngắn gọn về hộp carton 3 lớp.

## Đặc điểm hộp carton
Nội dung mục đặc điểm.

## Cách chọn sóng phù hợp
Nội dung mục chọn sóng.

## Câu hỏi thường gặp
### Có chống nước không?
Có thể cán màng PE để chống ẩm nhẹ.
"""
    intro, bodies, faq = _split_markdown_by_sections(md, sections, ["Có chống nước không?"])
    assert "Mở bài ngắn gọn" in intro
    assert bodies == ["Nội dung mục đặc điểm.", "Nội dung mục chọn sóng."]
    assert faq == [{"question": "Có chống nước không?", "answer": "Có thể cán màng PE để chống ẩm nhẹ."}]


def test_from_outline_endpoint_and_prompt_templates(client):
    # 1. Templates endpoint includes built-in prompts & supports saving/deleting a custom prompt
    tpl = client.get("/writing/templates", headers=HEADERS)
    assert tpl.status_code == 200
    assert len(tpl.json()["prompts"]) >= 3

    saved = client.post("/writing/templates/prompts", headers=HEADERS, json={
        "name": "Prompt vệ tinh ngắn",
        "pageType": "blog",
        "mode": "strict",
        "description": "Gọn 900 từ",
        "body": "Viết câu ngắn dưới 20 từ, tập trung vào ví dụ thực tế khi đóng gói hàng dễ vỡ.",
    })
    assert saved.status_code == 200
    prompt_id = saved.json()["id"]
    assert any(p["id"] == prompt_id for p in client.get("/writing/templates", headers=HEADERS).json()["prompts"])
    assert client.delete(f"/writing/templates/prompts/{prompt_id}", headers=HEADERS).status_code == 200

    # 2. Creating article from outline without auto-write saves directly into outline_review
    res = client.post("/writing/articles/from-outline", headers=HEADERS, json={
        "focusKeyword": "xốp nổ bọc hàng",
        "pageType": "blog",
        "outlineText": "H1: Hướng dẫn chọn xốp nổ bọc hàng\nH2: Xốp nổ 2 lớp và 3 lớp khác nhau thế nào?\n- Độ dày hạt khí\nH2: Cách chọn khổ cuộn tiết kiệm",
        "customPrompt": "Giữ văn phong thực tế, có ví dụ gói đồ gốm sứ.",
        "customPromptMode": "blend",
        "customResearch": "Cuộn xốp nổ 2 lớp phổ biến khổ 50cm, 1m2, dài 100m.",
        "writeNow": False,
    })
    assert res.status_code == 200, res.text
    article_id = res.json()["id"]
    assert res.json()["started"] is False
    assert res.json()["sections"] == 2

    detail = client.get(f"/writing/articles/{article_id}", headers=HEADERS).json()
    assert detail["status"] == "outline_review"
    assert [s["heading"] for s in detail["outline"]["outline"]["sections"]] == [
        "Xốp nổ 2 lớp và 3 lớp khác nhau thế nào?",
        "Cách chọn khổ cuộn tiết kiệm",
    ]

    # 3. Reject when neither outline, prompt, nor research is provided
    empty_res = client.post("/writing/articles/from-outline", headers=HEADERS, json={
        "focusKeyword": "màng pe",
        "pageType": "blog",
        "writeNow": False,
    })
    assert empty_res.status_code == 400

    # 4. Prompt-only (without outline) works and starts AI outline generation cleanly without stream_with_model error
    prompt_only = client.post("/writing/articles/from-outline", headers=HEADERS, json={
        "focusKeyword": "màng pe quấn pallet",
        "pageType": "blog",
        "customPrompt": "Viết ngắn gọn tập trung vào cách chọn độ dày micron.",
        "writeNow": False,
    })
    assert prompt_only.status_code == 200, prompt_only.text
    assert prompt_only.json()["started"] is True
    assert prompt_only.json()["sections"] == 0


def test_direct_prompt_write_runs_end_to_end_without_stream_error(client, llm):
    llm.streams = [[
        "# Hộp carton 3 lớp giá tốt\n\n"
        "Mở bài ngắn gọn về hộp carton 3 lớp.\n\n"
        "## Đặc điểm hộp carton 3 lớp\n"
        "Cấu tạo gồm 2 lớp mặt và 1 lớp sóng ở giữa.\n"
    ]]
    res = client.post("/writing/articles/from-outline", headers=HEADERS, json={
        "focusKeyword": "hộp carton 3 lớp",
        "pageType": "blog",
        "customPrompt": "Viết bài ngắn giới thiệu hộp carton 3 lớp.",
        "writeNow": True,
        "writeMode": "single_pass",
    })
    assert res.status_code == 200, res.text
    article_id = res.json()["id"]
    # Drain the background SSE stream to confirm stream_with_model executes cleanly to completion
    stream = client.get(f"/writing/articles/{article_id}/run", headers=HEADERS)
    assert stream.status_code == 200
    assert "event: done" in stream.text
    detail = client.get(f"/writing/articles/{article_id}", headers=HEADERS).json()
    assert detail["status"] == "draft"
    assert detail["draft"]["draft"]["sections"][0]["heading"] == "Đặc điểm hộp carton 3 lớp"


def test_parse_outline_unwraps_markdown_hash_combined_with_h_tags():
    raw = """
### **Title SEO:** Màng PE, màng chít đóng gói hàng hóa | Hupuna
### **Meta Description:** Mua màng PE trắng, đen đủ khổ tại Hupuna.
## **H1: Màng PE – Màng chít đóng gói hàng hóa**

### **H2: Màng PE là gì? (130 từ)**
- Giải đáp khái niệm sản phẩm

### **H2: Các loại màng PE Hupuna đang cung cấp**
#### **H3: Màng PE trắng**
- Dễ kiểm tra hàng hóa bên trong
#### **H3: Màng PE đen**
- Che kín hàng hóa, tránh lộ thông tin

### **H2: Câu hỏi thường gặp**
- Màng PE có tái chế được không?
"""
    parsed = parse_outline_text(raw, "màng pe", 1500)
    assert parsed["titles"][0] == "Màng PE, màng chít đóng gói hàng hóa | Hupuna"
    assert parsed["meta"] == "Mua màng PE trắng, đen đủ khổ tại Hupuna."
    assert parsed["h1"] == "Màng PE – Màng chít đóng gói hàng hóa"
    assert [(s["level"], s["heading"]) for s in parsed["sections"]] == [
        (2, "Màng PE là gì?"),
        (2, "Các loại màng PE Hupuna đang cung cấp"),
        (3, "Màng PE trắng"),
        (3, "Màng PE đen"),
    ]
    assert parsed["sections"][0]["targetWords"] == 130
    assert parsed["faq"] == ["Màng PE có tái chế được không?"]

