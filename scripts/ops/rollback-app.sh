#!/usr/bin/env bash
# الرجوع عن نشر البرنامج. يتشغّل بس لما فحص الإنتاج (app-smoke) يفشل.
#
# مكان كل بيئة (اتأكدنا منه من رؤوس الردود):
#   الإنتاج  teachers-manager.online  ← GitHub Pages من فرع main (وراه Cloudflare كـ proxy)
#   المعاينة test-teachers-manager…workers.dev ← Cloudflare Workers Builds من فرع test
#
#   bash scripts/ops/rollback-app.sh prod      ← revert لآخر merge على main + push ← GitHub Pages بينشر القديم (1-3 دقايق)
#   bash scripts/ops/rollback-app.sh preview   ← يرجّع معاينة test للنسخة اللي قبلها (محتاج CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID)
# قاعدة البيانات مابتتلمسش هنا: كل ملف SQL في ops/sql ليه سطور ROLLBACK لوحده.
set -euo pipefail
case "${1:-}" in
  prod)
    git fetch origin main
    git checkout main && git reset --hard origin/main
    LAST=$(git log --merges -n 1 --format=%H)
    [ -n "$LAST" ] || { echo "مفيش merge commit على main"; exit 1; }
    echo "هعمل revert لـ: $(git log -n1 --format='%h %s' "$LAST")"
    read -r -p "متأكد؟ اكتب yes: " ans; [ "$ans" = "yes" ] || { echo "اتلغى"; exit 1; }
    git revert --no-edit -m 1 "$LAST"
    git push origin main
    echo "✅ اتعمل revert. GitHub Pages هينشر النسخة القديمة خلال دقايق — بعدها شغّل app-smoke يدوي (target=main)."
    ;;
  preview)
    : "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN مش موجود}"; : "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID مش موجود}"
    npx --yes wrangler@4 rollback --name teachers-manager --message "rollback: test smoke failed" -y
    ;;
  *) echo "الاستخدام: rollback-app.sh prod|preview"; exit 2;;
esac
