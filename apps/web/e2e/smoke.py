from pathlib import Path
from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[3]
ARTIFACTS = ROOT / "tmp" / "e2e"
ARTIFACTS.mkdir(parents=True, exist_ok=True)
WEB_BASE_URL = "http://localhost:3000"


def assert_api(page) -> None:
    health = page.request.get("http://127.0.0.1:4100/api/v1/health")
    assert health.ok, f"Health endpoint failed: {health.status}"
    assert health.json()["data"]["status"] == "ok"

    workflow = page.request.get("http://127.0.0.1:4100/api/v1/workflow/items")
    assert workflow.ok, f"Workflow endpoint failed: {workflow.status}"
    assert workflow.json()["meta"]["total"] >= 4

    research = page.request.post(
        "http://127.0.0.1:4100/api/v1/research/runs",
        data={"seed": "hộp carton", "country": "VN", "language": "vi"},
        timeout=30_000,
    )
    assert research.ok, f"Research endpoint failed: {research.status}"
    provider_ids = {provider["id"] for provider in research.json()["data"]["run"]["providers"]}
    assert {
        "google-autocomplete",
        "youtube-suggest",
        "google-news-suggest",
        "google-shopping-suggest",
        "bing-suggest",
        "wikipedia-opensearch",
        "keywordtool-guest",
        "keywordtool-google",
        "keywords-everywhere",
        "semrush-keywords",
        "seranking-keywords",
        "ahrefs-keywords",
    }.issubset(provider_ids), provider_ids


def assert_routes(page) -> None:
    expected = {
        "/overview": "Bàn điều hành tăng trưởng",
        "/research": "Tìm cơ hội SEO với Hupuna Keyword Magic.",
        "/competitors": "Phân tích SERP và khoảng trống đối thủ",
        "/strategy": "Từ danh sách thành bản đồ tăng trưởng",
        "/content": "Content Studio",
        "/review": "Duyệt điều quan trọng, không sửa việc lặp lại",
        "/publishing": "Xuất bản an toàn, có thể truy vết",
        "/performance": "Hiệu suất organic có nguồn",
        "/site-audit": "Site Audit có giới hạn và kiểm soát",
        "/operations": "Tích hợp, quota và job ledger",
    }
    for path, heading in expected.items():
        response = page.goto(f"{WEB_BASE_URL}{path}")
        page.wait_for_load_state("networkidle")
        assert response is not None and response.ok, f"Route failed: {path}"
        page.get_by_role("heading", name=heading, exact=True).wait_for()


def assert_desktop_layout(page) -> None:
    page.goto(f"{WEB_BASE_URL}/overview")
    page.wait_for_load_state("networkidle")
    page.get_by_text("Chưa có cơ hội đã xác minh", exact=True).wait_for()
    stats = page.locator("section[aria-label='Chỉ số chính']")
    stat_layout = stats.evaluate(
        "element => ({ display: getComputedStyle(element).display, columns: getComputedStyle(element).gridTemplateColumns })"
    )
    pipeline = page.locator("div[aria-label='Tiến độ content pipeline']")
    pipeline_layout = pipeline.evaluate(
        "element => ({ display: getComputedStyle(element).display, columns: getComputedStyle(element).gridTemplateColumns })"
    )
    if stat_layout["display"] != "grid":
        stylesheets = page.evaluate(
            """() => Array.from(document.styleSheets).map(sheet => ({
                href: sheet.href,
                rules: (() => { try { return sheet.cssRules.length } catch { return -1 } })()
            }))"""
        )
        resources = page.evaluate(
            """() => performance.getEntriesByType('resource')
                .filter(entry => entry.name.includes('.css'))
                .map(entry => ({ name: entry.name, size: entry.transferSize }))"""
        )
        print({"viewport": page.viewport_size, "class": stats.get_attribute("class"), "stylesheets": stylesheets, "resources": resources})
    assert stat_layout["display"] == "grid" and len(stat_layout["columns"].split()) == 4, stat_layout
    assert pipeline_layout["display"] == "grid" and len(pipeline_layout["columns"].split()) == 5, pipeline_layout


def assert_content_interaction(page) -> None:
    page.goto(f"{WEB_BASE_URL}/content")
    page.wait_for_load_state("networkidle")
    page.get_by_placeholder("Tìm title hoặc keyword…").fill("bóng khí")
    page.get_by_text("1 content items · API live", exact=True).wait_for()
    page.get_by_role("button", name="Bảng giá bóng khí đóng gói theo quy cách 2027").click()
    inspector = page.locator("aside[aria-label^='Chi tiết']")
    approve = inspector.get_by_role("button", name="Đã phê duyệt")
    if approve.count() > 0:
        approve.click()
    else:
        inspector.get_by_role("button").first.click()
    page.wait_for_timeout(300)
    page.screenshot(path=ARTIFACTS / "content-studio.png", full_page=True)


def assert_keyword_interaction(page) -> None:
    page.goto(f"{WEB_BASE_URL}/research")
    page.wait_for_load_state("networkidle")
    market = page.get_by_label("Thị trường")
    market.select_option("US")
    market.select_option("VN")
    page.screenshot(path=ARTIFACTS / "keyword-landing.png", full_page=True)
    page.get_by_label("Từ khóa gốc").fill("hộp carton")
    page.get_by_role("button", name="Tìm kiếm", exact=True).click()
    provider_panel = page.get_by_label("Nguồn dữ liệu research")
    provider_panel.get_by_text("Nguồn phân tích đa kênh", exact=True).wait_for()
    provider_panel.locator("summary").click()
    provider_panel.get_by_text("YouTube Suggest", exact=True).wait_for()
    provider_panel.get_by_text("Wikipedia OpenSearch", exact=True).wait_for()
    provider_panel.locator("summary").click()
    page.get_by_label("Volume filter").click()
    page.get_by_role("button", name="101–1.000", exact=True).click()
    page.get_by_role("button", name="Xóa phạm vi", exact=True).click()
    page.get_by_label("Volume filter").click()
    page.get_by_role("button", name="Câu hỏi", exact=True).click()
    page.locator("tbody tr").first.wait_for()
    page.get_by_role("button", name="Tất cả", exact=True).click()
    page.get_by_role("button", name="Bộ lọc nâng cao", exact=False).click()
    include_terms = page.get_by_label("Bao gồm một trong các từ")
    include_terms.fill("đóng hàng")
    include_terms.fill("")
    page.get_by_role("button", name="Bộ lọc nâng cao", exact=False).click()
    page.get_by_role("button", name="Khớp chính xác", exact=True).click()
    page.get_by_role("heading", name="1 từ khóa", exact=True).wait_for()
    page.get_by_role("checkbox", name="Chọn hộp carton", exact=True).check()
    page.get_by_role("button", name="Lưu hộp carton", exact=True).click()
    page.get_by_role("button", name="Đã lưu 1", exact=True).wait_for()
    page.get_by_role("button", name="Bộ lọc nâng cao", exact=True).click()
    page.get_by_label("Bộ lọc nâng cao").wait_for()
    page.get_by_label("Quản lý cột", exact=True).click()
    page.get_by_text("Cột hiển thị", exact=True).wait_for()
    page.get_by_label("Quản lý cột", exact=True).click()
    page.get_by_role("button", name="Gửi 1 từ khóa", exact=True).click()
    page.get_by_role("status").filter(has_text="content item").wait_for()
    page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)")
    page.wait_for_timeout(300)
    page.screenshot(path=ARTIFACTS / "keyword-explorer.png", full_page=True)


def assert_live_intelligence_pages(page) -> None:
    page.goto(f"{WEB_BASE_URL}/competitors")
    page.wait_for_load_state("networkidle")
    page.get_by_text("not_configured", exact=False).first.wait_for()
    page.get_by_role("button", name="Phân tích", exact=True).click()
    page.get_by_text("Thiếu DATAFORSEO_LOGIN/PASSWORD", exact=False).wait_for()
    page.get_by_text("Chưa có SERP snapshot", exact=True).wait_for()
    page.screenshot(path=ARTIFACTS / "competitors-no-config.png", full_page=True)

    page.goto(f"{WEB_BASE_URL}/site-audit")
    page.wait_for_load_state("networkidle")
    page.get_by_label("URL bắt đầu").fill("https://example.com/")
    audit_button = page.get_by_role("button", name="Chạy audit", exact=True)
    audit_button.click()
    expect(audit_button).to_be_enabled(timeout=15_000)
    page.get_by_text("Example Domain", exact=True).wait_for()
    page.screenshot(path=ARTIFACTS / "site-audit-live.png", full_page=True)

    page.goto(f"{WEB_BASE_URL}/operations")
    page.wait_for_load_state("networkidle")
    page.get_by_text("Wikipedia OpenSearch", exact=True).wait_for()
    page.get_by_text("Keyword Tool Guest MCP", exact=True).wait_for()
    page.get_by_text("SE Ranking Keyword Research", exact=True).wait_for()
    page.get_by_text("Ahrefs Keywords Explorer", exact=True).wait_for()
    page.get_by_text("Google Ads Keyword Planner", exact=True).wait_for()
    page.get_by_text("Google Trends alpha", exact=True).wait_for()
    page.get_by_text("unavailable", exact=True).first.wait_for()
    page.screenshot(path=ARTIFACTS / "operations.png", full_page=True)


def assert_mobile_navigation(page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(f"{WEB_BASE_URL}/overview")
    page.wait_for_load_state("networkidle")
    page.get_by_role("button", name="Mở menu").click()
    page.get_by_role("navigation", name="Điều hướng SEO").wait_for()
    page.wait_for_timeout(300)
    page.screenshot(path=ARTIFACTS / "mobile-navigation.png", full_page=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    browser_errors = []
    page.on("console", lambda message: browser_errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: browser_errors.append(str(error)))

    assert_api(page)
    assert_routes(page)
    assert_desktop_layout(page)
    page.screenshot(path=ARTIFACTS / "overview-final.png", full_page=True)
    assert_keyword_interaction(page)
    assert_live_intelligence_pages(page)
    assert_content_interaction(page)
    assert_mobile_navigation(page)

    assert not browser_errors, f"Browser errors: {browser_errors}"
    print(f"Smoke test passed. Artifacts: {ARTIFACTS}")
    browser.close()
