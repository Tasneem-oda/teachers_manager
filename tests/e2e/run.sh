#!/usr/bin/env bash
# اختبار «من غير نت» على Chrome حقيقي (Playwright): الفتح الفوري، من غير نت، الطابور في الخلفية، تحضير الصفحات.
#   bash tests/e2e/run.sh        (محتاج: python3 + playwright + google-chrome)
# بينسخ الملفات المتتبعة لفولدر مؤقت + صفحة الاختبار، وبيشغّل سيرفر n8n وهمي (مفيش أي طلب حقيقي للسيرفر).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; SITE="$(mktemp -d)"
cd "$ROOT" && git ls-files -z | xargs -0 -I{} cp --parents {} "$SITE/" && cp tests/e2e/e2e.html "$SITE/e2e.html"
python3 tests/e2e/mock_n8n.py 8766 & M=$!; python3 tests/e2e/site.py "$SITE" 8770 & S=$!
trap 'kill $M $S 2>/dev/null; rm -rf "$SITE"' EXIT
sleep 1; NO_PROXY=127.0.0.1,localhost python3 tests/e2e/test_offline.py
NO_PROXY=127.0.0.1,localhost python3 tests/e2e/test_update.py "$SITE"
