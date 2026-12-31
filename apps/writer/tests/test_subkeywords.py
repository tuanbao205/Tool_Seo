from writer.infra.llm import LlmError
from writer.services.subkeywords_service import SubKeywordItem, SubKeywordPlan, build_suggest_seeds, suggest_subkeywords


class _FakeBe:
    def __init__(self, suggestions):
        self.suggestions = suggestions
        self.calls = []

    def suggest(self, queries):
        self.calls.append(queries)
        return list(self.suggestions)


class _FakeLlm:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error

    def json_call(self, *_args, **_kwargs):
        if self.error:
            raise self.error
        return self.result


def test_build_suggest_seeds_returns_six_vietnamese_queries():
    seeds = build_suggest_seeds("hộp carton 3 lớp")
    assert len(seeds) == 6
    assert seeds[0] == "hộp carton 3 lớp"
    assert any("cách chọn" in s for s in seeds)


def test_suggest_subkeywords_dedupes_existing_and_marks_google_source():
    be = _FakeBe([
        "hộp carton 3 lớp",
        "hộp carton 3 lớp giá bao nhiêu",
        "cách chọn hộp carton 3 lớp đóng hàng",
        "hộp carton 3 lớp đã có",
    ])
    llm = _FakeLlm(
        SubKeywordPlan(items=[
            SubKeywordItem(
                keyword="hộp carton 3 lớp",  # duplicate of main -> dropped
                angle="Trùng từ khóa chính",
                page_type="blog",
                intent="informational",
                source="google",
            ),
            SubKeywordItem(
                keyword="hộp carton 3 lớp đã có",  # duplicate of existing -> dropped
                angle="Đã có",
                page_type="blog",
                intent="informational",
                source="google",
            ),
            SubKeywordItem(
                keyword="hộp carton 3 lớp giá bao nhiêu",
                angle="Bảng giá tham khảo theo kích thước và số lượng đặt in",
                page_type="product",
                intent="transactional",
                source="ai",  # present in Google -> normalized to "google"
            ),
            SubKeywordItem(
                keyword="hộp carton 3 lớp đựng mỹ phẩm",
                angle="Gợi ý chọn size và sóng giấy bảo vệ chai lọ mỹ phẩm",
                page_type="blog",
                intent="commercial",
                source="ai",
            ),
        ])
    )
    res = suggest_subkeywords(
        be,
        llm,
        "hộp carton 3 lớp",
        existing_keywords=["hộp carton 3 lớp đã có"],
        count=3,
        page_type="mixed",
    )
    assert res["googleCount"] == 2
    assert len(res["items"]) == 3
    assert res["items"][0]["keyword"] == "hộp carton 3 lớp giá bao nhiêu"
    assert res["items"][0]["source"] == "google"
    assert res["items"][1]["keyword"] == "hộp carton 3 lớp đựng mỹ phẩm"
    assert res["items"][1]["source"] == "ai"
    # Backfilled from remaining Google candidate to reach count=3
    assert res["items"][2]["keyword"] == "cách chọn hộp carton 3 lớp đóng hàng"
    assert res["items"][2]["source"] == "google"


def test_suggest_subkeywords_falls_back_to_google_when_llm_fails():
    be = _FakeBe([
        "giá màng pe quấn pallet",
        "so sánh màng pe 17mic và 23mic",
        "danh gia tu duy",  # irrelevant noise -> dropped
        "gia mang pe quan pallet",  # accentless duplicate of accented -> dropped
    ])
    llm = _FakeLlm(error=LlmError("rate limit"))
    res = suggest_subkeywords(be, llm, "màng pe quấn pallet", count=5, page_type="mixed")
    assert res["aiUsed"] is False
    assert res["aiWarning"]
    assert len(res["items"]) == 2
    assert res["items"][0]["keyword"] == "giá màng pe quấn pallet"
    assert res["items"][0]["pageType"] == "product"
    assert res["items"][0]["intent"] == "transactional"
    assert res["items"][1]["pageType"] == "blog"
    assert res["items"][1]["intent"] == "commercial"
