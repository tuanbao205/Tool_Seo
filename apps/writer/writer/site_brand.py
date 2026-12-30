"""Tách bối cảnh thương hiệu giữa web chính (Hupuna) và các website vệ tinh (viết trung tính, không nhắc Hupuna)."""

from urllib.parse import urlsplit

DEFAULT_MAIN_SITE_URL = "https://hupuna.com"


def site_host(url: str | None) -> str:
    if not url:
        return ""
    raw = url.strip()
    if not raw:
        return ""
    if "://" not in raw:
        raw = f"https://{raw}"
    try:
        return (urlsplit(raw).hostname or "").lower().removeprefix("www.")
    except ValueError:
        return ""


def is_satellite_site(target_site_url: str | None, main_site_url: str = DEFAULT_MAIN_SITE_URL) -> bool:
    """True chỉ khi bài có target_site_url thuộc tên miền khác web chính (hupuna.com)."""
    target = site_host(target_site_url)
    if not target:
        return False
    main = site_host(main_site_url) or "hupuna.com"
    return target != main


def is_satellite_article(article: dict | None, main_site_url: str = DEFAULT_MAIN_SITE_URL) -> bool:
    if not isinstance(article, dict):
        return False
    return is_satellite_site(article.get("target_site_url"), main_site_url)


def satellite_brand_block(article: dict | None, main_site_url: str = DEFAULT_MAIN_SITE_URL) -> str | None:
    """Khối chỉ dẫn ghi đè giọng thương hiệu cho bài vệ tinh; trả None với bài web chính Hupuna."""
    if not is_satellite_article(article, main_site_url):
        return None
    host = site_host(article.get("target_site_url"))
    return (
        "<quy_dinh_thuong_hieu>\n"
        f"QUY ĐỊNH BẮT BUỘC CHO WEBSITE VỆ TINH ({host}) — ƯU TIÊN CAO HƠN MỌI CHỈ DẪN XƯNG HÔ HUPUNA:\n"
        f"- Bài viết này xuất bản độc lập trên website {host}, KHÔNG phải trên hupuna.com.\n"
        '- TUYỆT ĐỐI KHÔNG viết từ "Hupuna" ở bất kỳ chỗ nào: tiêu đề SEO, meta description, H1, H2, H3, mở bài, thân bài, ví dụ minh họa hay FAQ.\n'
        '- Viết theo giọng tư vấn khách quan, trung tính, gọi người đọc là "bạn"; không tự xưng "Hupuna", không xưng "chúng tôi" hay "quý khách".\n'
        '- Mở bài viết trực tiếp vào chủ đề (VD: "Bài viết dưới đây hướng dẫn cách đo..." — KHÔNG viết "Bài viết dưới đây, Hupuna đi qua...").\n'
        '- Tiêu đề H2/H3 viết trung tính (VD: "Cách đặt mua hộp carton nắp gài số lượng lớn", "Lưu ý khi đặt sản xuất theo yêu cầu" — KHÔNG viết "... tại Hupuna").\n'
        '- Khi nói về việc đặt hàng hoặc liên hệ tư vấn, dùng cách diễn đạt trung tính như "nhà cung cấp", "xưởng sản xuất" hoặc "liên hệ qua biểu mẫu bên dưới", không gọi tên Hupuna.\n'
        "</quy_dinh_thuong_hieu>"
    )
