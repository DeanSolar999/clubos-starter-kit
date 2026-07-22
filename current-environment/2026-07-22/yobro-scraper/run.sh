#!/bin/bash
cd "$(dirname "$0")"
source .env 2>/dev/null
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
node main.js 2>&1 | tee -a ./logs/scrape-$(date +%Y%m%d).log
