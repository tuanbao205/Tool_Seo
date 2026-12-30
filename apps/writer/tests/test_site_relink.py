from fakes import HEADERS
from test_edit import written


def test_satellite_article_passes_target_site_url_and_never_falls_back_to_main_products(client, be):
    be.targets = []
    body = {
        "focusKeyword": "xốp nổ bọc hàng dễ vỡ",
        "secondaryKeywords": [],
        "questions": [],
        "groupId": 0,
        "intent": "informational",
        "pageType": "blog",
        "targetSiteId": "wps_xop",
        "targetSiteUrl": "https://xopnobochang.com",
    }
    res = client.post("/writing/articles", json=body, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["targetSiteId"] == "wps_xop"
    assert data["targetSiteUrl"] == "https://xopnobochang.com"
    assert "https://xopnobochang.com" in getattr(be, "link_site_urls", [])


def test_relink_site_drops_old_domain_internal_links_keeps_external_and_adds_new_site_links(client, llm, store, be):
    article_id = written(client, llm, store, be)
    article = client.get(f"/writing/articles/{article_id}", headers=HEADERS).json()

    # Seed one old-domain internal link and one external link (non-overlapping) on the current draft.
    draft_ver = store.get_version(article["draftVersionId"])
    content = dict(draft_ver["content"])
    section_text = content["draft"]["sections"][0]["text"]
    content["draft"]["sections"][0]["text"] = (
        section_text + " Tham khảo bảng giá thùng carton 5 lớp sóng B theo tiêu chuẩn đóng gói hiện hành."
    )
    content["links"] = [
        {
            "sectionIndex": 0,
            "anchor": "thùng carton 5 lớp",
            "url": "https://hupuna.com/thung-carton-5-lop",
            "kind": "internal",
        },
        {
            "sectionIndex": 0,
            "anchor": "tiêu chuẩn đóng gói",
            "url": "https://iso.org/standard/packaging",
            "kind": "external",
        },
    ]
    ver = store.add_version(article_id, "draft", content, draft_ver["report"], "user", "seed", "test@local")
    store.update_article(article_id, draft_version_id=ver, status="approved", approved_version_id=ver)

    be.targets = [
        {
            "id": "post:99",
            "title": "bảng giá thùng carton 5 lớp sóng B",
            "url": "https://xopnobochang.com/bang-gia-thung-carton-5-lop-song-b",
            "kind": "post",
        },
        {
            "id": "product:100",
            "title": "Thùng carton 35x30x8cm 5 lớp",
            "url": "https://xopnobochang.com/thung-carton-35x30x8cm-5-lop",
            "kind": "product",
        },
        {
            "id": "post:101",
            "title": "Địa chỉ mua thùng carton tại Sóc Sơn",
            "url": "https://xopnobochang.com/thung-carton-tai-soc-son",
            "kind": "post",
        },
    ]

    res = client.post(
        f"/writing/articles/{article_id}/relink-site",
        json={"targetSiteId": "wps_xop", "targetSiteUrl": "https://xopnobochang.com"},
        headers=HEADERS,
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["targetSiteId"] == "wps_xop"
    assert payload["targetSiteUrl"] == "https://xopnobochang.com"
    assert payload["removedCount"] == 1
    assert payload["addedCount"] == 1

    updated = client.get(f"/writing/articles/{article_id}", headers=HEADERS).json()
    urls = [l["url"] for l in updated["draft"]["links"]]
    assert "https://hupuna.com/thung-carton-5-lop" not in urls
    assert "https://iso.org/standard/packaging" in urls
    assert "https://xopnobochang.com/bang-gia-thung-carton-5-lop-song-b" in urls
    assert "https://xopnobochang.com/thung-carton-35x30x8cm-5-lop" not in urls
    assert "https://xopnobochang.com/thung-carton-tai-soc-son" not in urls
    assert updated["status"] == "approved"
