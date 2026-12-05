#!/bin/bash
# Wednesday Scramble sign-in setup (Dec 4, 2026). Run in Google Cloud Shell:
#   curl -sL mvwns.com/w.sh | bash -s dev        <- the dev copy (wns-scramble-dev) first
#   curl -sL mvwns.com/w.sh | bash -s live       <- the real league database (wns-scramble)
#   curl -sL mvwns.com/w.sh | bash -s dev undo   <- put the database rules back the way they were
#
# What it does for that database (Scramble-only logins, Dec 5, 2026):
#   1. Turns on the Google services it needs.
#   2. Sign-in: text code and emailed link, mvwns.com allowed, texts to US numbers.
#   3. The sign-in list: David, Karey and Clint as Admin (wnsMembers). Players are added in
#      Admin -> Players (Mobile / Email).
#   4. Robots: a "msg-signer" account that the MSG App (owners only) and the GHIN bot sign as;
#      the GHIN bot (GitHub) signs in with no key file.
#   5. Saves a copy of the current database rules, then switches on the members-only rules
#      (tools/wns-firestore.rules). "undo" switches the saved copy back on.
# Safe to run again.
# © 2026 Money Shots Golf. All rights reserved.
set -u
T="${1:-}"; MODE="${2:-}"
case "$T" in
  dev)  P=wns-scramble-dev; MSG_PROJECTS="msg-golf-dev msg-golf-qa" ;;
  live) P=wns-scramble;     MSG_PROJECTS="msg-dev-74f88" ;;
  *) echo "Say which one: dev or live.  Example: curl -sL mvwns.com/w.sh | bash -s dev"; exit 1 ;;
esac
LIVE=wns-scramble
SIGNER="msg-signer@$P.iam.gserviceaccount.com"
BOT="ghin-bot@$LIVE.iam.gserviceaccount.com"
REPO="DavidsMalibu99/golf"
PREV_FILE="$HOME/wns-rules-previous-$P.txt"
ok()   { echo "  ✓ $*"; }
warn() { echo "  ! $*"; }
die()  { echo; echo "STOPPED: $*"; echo "Send Claude a screenshot of this window."; exit 1; }
api()  { curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $P" -H "Content-Type: application/json" "$@"; }

echo "== Wednesday Scramble sign-in setup: $P (signed in to Google as $(gcloud config get-value account 2>/dev/null)) =="
gcloud projects describe "$P" --format='value(projectId)' >/dev/null 2>&1 || die "This Google login can't open $P. Switch to the login that owns it (gcloud auth login) and run it again."

# ---------- undo: switch the saved rules back on ----------
if [ "$MODE" = "undo" ]; then
  [ -s "$PREV_FILE" ] || die "No saved rules for $P in this Cloud Shell ($PREV_FILE)."
  OLD=$(cat "$PREV_FILE")
  api -X PATCH "https://firebaserules.googleapis.com/v1/projects/$P/releases/cloud.firestore" \
    -d "{\"release\":{\"name\":\"projects/$P/releases/cloud.firestore\",\"rulesetName\":\"$OLD\"}}" | grep -q rulesetName \
    && { ok "The old rules are back on for $P."; echo "ALL DONE (undo)."; exit 0; } || die "Could not switch the old rules back on."
fi

echo "== 1. Google services =="
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com identitytoolkit.googleapis.com firebaserules.googleapis.com sts.googleapis.com --project="$P" >/dev/null 2>&1 && ok "on for $P" || warn "could not turn on every service for $P"
[ "$P" != "$LIVE" ] && { gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$LIVE" >/dev/null 2>&1 && ok "on for $LIVE (GHIN bot sign-in)" || warn "could not turn on services for $LIVE"; }
for M in $MSG_PROJECTS; do
  gcloud services enable iamcredentials.googleapis.com --project="$M" >/dev/null 2>&1 && ok "on for $M" || warn "could not turn on the signing service for $M (may already be on)"
done

# Firebase sign-in must be switched on once in the console for this project.
CFG=$(api "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config")
if echo "$CFG" | grep -q CONFIGURATION_NOT_FOUND; then
  echo
  echo "  One click first: open https://console.firebase.google.com/project/$P/authentication"
  echo "  and press \"Get started\" (no sign-in methods need turning on). Then run this again."
  exit 1
fi
ok "Firebase sign-in is switched on for $P"

echo "== 2. Sign-in: text code and emailed link =="
CFGJSON=$(api "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config")
PATCH=$(T="$T" python3 -c '
import json,sys,os
c=json.loads(sys.stdin.read() or "{}")
doms=set(c.get("authorizedDomains",[]))|{"mvwns.com","www.mvwns.com"}
phone={"enabled":True}
if os.environ["T"]=="dev": phone["testPhoneNumbers"]={"+16505550142":"314159"}
print(json.dumps({"signIn":{"email":{"enabled":True,"passwordRequired":False},"phoneNumber":phone},
  "authorizedDomains":sorted(doms),"smsRegionConfig":{"allowlistOnly":{"allowedRegions":["US"]}}}))' <<<"$CFGJSON")
R=$(api -X PATCH "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config?updateMask=signIn.email,signIn.phoneNumber,authorizedDomains,smsRegionConfig" -d "$PATCH")
if echo "$R" | grep -q '"authorizedDomains"'; then ok "text code + email link on; mvwns.com allowed; texts to US numbers"
else warn "could not switch every sign-in setting on: $(echo "$R" | head -c 300)"; fi
[ "$T" = "dev" ] && ok "DEV test number: (650) 555-0142, code 314159 (no text is sent)"

echo "== 3. Sign-in list: Admin =="
member() { # key name owner
  local K="$1" NM="$2" OW="$3" ENC
  ENC=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "$K")
  api -X PATCH "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/wnsMembers/$ENC" \
    -d "{\"fields\":{\"name\":{\"stringValue\":\"$NM\"},\"owner\":{\"booleanValue\":$OW},\"kind\":{\"stringValue\":\"$( [[ "$K" == *@* ]] && echo email || echo phone )\"}}}" | grep -q '"name"' \
    && ok "$NM ($K)" || warn "could not add $K"
}
member "davidmeyer@moneyshotsgolf.com" "David Meyer" true
member "+18323708557" "David Meyer" true
member "kareycarter@moneyshotsgolf.com" "Karey Carter" true
member "clintacus@yahoo.com" "Clint Wedgeworth" true
member "+12814138783" "Clint Wedgeworth" true
[ "$T" = "dev" ] && member "+16505550142" "Test login (DEV)" true

echo "== 4. msg-signer (the MSG App and the GHIN bot sign as it) =="
gcloud iam service-accounts describe "$SIGNER" --project="$P" >/dev/null 2>&1 \
  || gcloud iam service-accounts create msg-signer --project="$P" --display-name="MSG Golf sign-in for the Wednesday Scramble" >/dev/null \
  || die "Could not make the msg-signer account."
ok "$SIGNER"
for M in $MSG_PROJECTS; do
  N=$(gcloud projects describe "$M" --format='value(projectNumber)' 2>/dev/null)
  [ -n "$N" ] || { warn "can't see $M from this login; skipped"; continue; }
  for SA in "$N-compute@developer.gserviceaccount.com" "$M@appspot.gserviceaccount.com"; do
    gcloud iam service-accounts add-iam-policy-binding "$SIGNER" --project="$P" \
      --member="serviceAccount:$SA" --role=roles/iam.serviceAccountTokenCreator --condition=None --quiet >/dev/null 2>&1 \
      && ok "$M's server functions may sign ($SA)" || { [ "${SA%%@*}" = "$M" ] || warn "could not let $SA sign"; }
  done
done

echo "== 5. GHIN bot sign-in (GitHub, no key file) =="
LN=$(gcloud projects describe "$LIVE" --format='value(projectNumber)')
gcloud iam workload-identity-pools describe github --location=global --project="$LIVE" >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools create github --location=global --project="$LIVE" --display-name="GitHub" >/dev/null 2>&1
gcloud iam workload-identity-pools providers describe github-actions --workload-identity-pool=github --location=global --project="$LIVE" >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools providers create-oidc github-actions --workload-identity-pool=github --location=global --project="$LIVE" \
       --issuer-uri="https://token.actions.githubusercontent.com" \
       --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
       --attribute-condition="assertion.repository=='$REPO'" >/dev/null 2>&1
gcloud iam service-accounts describe "$BOT" --project="$LIVE" >/dev/null 2>&1 \
  || gcloud iam service-accounts create ghin-bot --project="$LIVE" --display-name="GHIN bot (GitHub)" >/dev/null 2>&1
gcloud iam service-accounts add-iam-policy-binding "$BOT" --project="$LIVE" --role=roles/iam.workloadIdentityUser --condition=None --quiet \
  --member="principalSet://iam.googleapis.com/projects/$LN/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" >/dev/null 2>&1 \
  && ok "GitHub ($REPO) may act as the GHIN bot" || warn "could not set up the GHIN bot's GitHub sign-in"
gcloud iam service-accounts add-iam-policy-binding "$SIGNER" --project="$P" \
  --member="serviceAccount:$BOT" --role=roles/iam.serviceAccountTokenCreator --condition=None --quiet >/dev/null 2>&1 \
  && ok "the GHIN bot may sign in to $P" || warn "could not let the GHIN bot sign in to $P"

echo "== 6. Members-only database rules =="
rm -rf "$HOME/golf-w" && git clone -q --depth 1 "https://github.com/$REPO" "$HOME/golf-w" || die "Could not download the rules."
RULES="$HOME/golf-w/tools/wns-firestore.rules"
CUR=$(api "https://firebaserules.googleapis.com/v1/projects/$P/releases/cloud.firestore" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("rulesetName",""))' 2>/dev/null)
if [ -n "$CUR" ]; then
  SAVE="$HOME/wns-rules-backup-$P-$(date +%Y%m%d-%H%M).rules"
  api "https://firebaserules.googleapis.com/v1/$CUR" | python3 -c 'import sys,json; print(json.load(sys.stdin)["source"]["files"][0]["content"])' > "$SAVE" 2>/dev/null
  grep -q "wnsMember" "$SAVE" 2>/dev/null || echo "$CUR" > "$PREV_FILE" # keep the pre-sign-in rules for undo
  ok "current rules saved to $SAVE"
fi
BODY=$(python3 -c 'import sys,json; print(json.dumps({"source":{"files":[{"name":"firestore.rules","content":open(sys.argv[1]).read()}]}}))' "$RULES")
NEW=$(api -X POST "https://firebaserules.googleapis.com/v1/projects/$P/rulesets" -d "$BODY" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("name","")) if d.get("name") else print("ERR "+json.dumps(d)[:600])')
case "$NEW" in projects/*) ok "rules checked by Google: $NEW" ;; *) die "Google refused the rules: $NEW" ;; esac
api -X PATCH "https://firebaserules.googleapis.com/v1/projects/$P/releases/cloud.firestore" \
  -d "{\"release\":{\"name\":\"projects/$P/releases/cloud.firestore\",\"rulesetName\":\"$NEW\"}}" | grep -q rulesetName \
  || die "Could not switch the new rules on."
ok "members-only rules are on for $P"
echo
echo "ALL DONE for $P. Undo the rules any time: curl -sL mvwns.com/w.sh | bash -s $T undo"
