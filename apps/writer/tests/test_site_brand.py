from writer.domain.complete import add_reading_line
from writer.domain.context import render_facts
from writer.services.export_service import CONTACT_FORM_SHORTCODE, _contact_cta_text, to_html
from writer.domain.site_brand import is_satellite_article, satellite_brand_block


def test_main_site_and_legacy_articles_keep_hupuna_behavior():
    main_article = {"focus_keyword": "hộp carton 3 lớp", "facts": "Giao nhanh nội thành.", "target_site_url": "https://hupuna.com"}
    legacy_article = {"focus_keyword": "hộp carton 3 lớp", "facts": "Giao nhanh nội thành."}
    company = {"brand": "Hupuna", "contact": "0900 123 456", "facts": "Chính sách Hupuna"}

    for article in (main_article, legacy_article):
        assert is_satellite_article(article) is False
        assert satellite_brand_block(article) is None
        rendered = render_facts(article, company, [])
        assert "Hupuna" in rendered
        assert "0900 123 456" in rendered

    assert "Hupuna" in _contact_cta_text("hộp carton 3 lớp", satellite=False)
    line = add_reading_line("Đoạn văn mẫu.", "Hộp carton 3 lớp nắp gài", product=True, satellite=False)
    assert line and "tại Hupuna." in line


def test_satellite_article_is_strictly_neutral_and_keeps_contact_form():
    sat_article = {
        "focus_keyword": "hộp carton nắp gài",
        "facts": "Nhận đơn từ 100 hộp.",
        "target_site_url": "https://baobicarton.net",
    }
    company = {"brand": "Hupuna", "contact": "0900 123 456", "facts": "Chính sách Hupuna"}

    assert is_satellite_article(sat_article) is True
    block = satellite_brand_block(sat_article)
    assert block is not None and "baobicarton.net" in block and "TUYỆT ĐỐI KHÔNG" in block

    rendered = render_facts(sat_article, company, [])
    assert "Nhận đơn từ 100 hộp." in rendered
    assert "Hupuna" not in rendered
    assert "0900 123 456" not in rendered

    cta = _contact_cta_text("hộp carton nắp gài", satellite=True)
    assert "hupuna" not in cta.lower()
    assert "để lại thông tin liên hệ bên dưới" in cta

    body_html, _ = to_html(
        {"focusKeyword": "hộp carton nắp gài", "intro": "Mở bài.", "sections": [{"heading": "Mục 1", "level": 2, "text": "Nội dung."}]},
        [],
        satellite=True,
    )
    assert CONTACT_FORM_SHORTCODE in body_html
    assert "hupuna" not in body_html.lower()

    line = add_reading_line("Đoạn văn mẫu.", "Hộp carton 3 lớp nắp gài", product=True, satellite=True)
    assert line and "hupuna" not in line.lower()
