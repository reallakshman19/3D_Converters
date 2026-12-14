#!/usr/bin/env bash
# Poll the same run/name lookup used by deploy-pages. A successful upload
# can precede its visibility in the Actions REST API.
set -euo pipefail

if [[ -z "${PAGES_ARTIFACT_ID:-}" || -z "${PAGES_ARTIFACT_NAME:-}" ]]; then
  echo "::warning::Artifact upload identity unavailable; letting deploy-pages diagnose the deployment."
  exit 0
fi

endpoint="repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts?name=${PAGES_ARTIFACT_NAME}&per_page=100"
for delay in 0 2 4 8 16 32 60; do
  if (( delay > 0 )); then sleep "$delay"; fi
  if ids=$(timeout 15s gh api --paginate "$endpoint" --jq '.artifacts[] | select(.expired == false) | .id'); then
    if [[ "$ids" == "$PAGES_ARTIFACT_ID" ]]; then
      echo "Pages artifact $PAGES_ARTIFACT_ID is visible for this attempt."
      exit 0
    fi
    echo "Waiting for unique Pages artifact $PAGES_ARTIFACT_ID in this run."
  else
    echo "Artifact metadata request failed; retrying within the bounded window."
  fi
done

# This is a readiness hint, not a deployment gate. Preserve the actual
# deploy action's success/failure and provider diagnostics.
echo "::warning::Artifact visibility not confirmed after bounded retries; proceeding to deploy-pages."
