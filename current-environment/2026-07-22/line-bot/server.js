require('dotenv').config();
const express = require('express');
const { middleware, messagingApi } = require('@line/bot-sdk');
const { askClaude } = require('./claude-handler');
const { getHistory, addMessage } = require('./memory-store');
const { parseCommand, parseDispatch, getHelpText } = require('./command-parser');
const { ADMIN_USER_ID } = require('./config');
const { dispatch } = require('./agent-dispatch');
const { checkRateLimit, isCoolingDown, setCooldown } = require('./rate-limiter');
const { getRole } = require('./permission');
const { addModerator, removeModerator, getModeratorList } = require('./moderator-store');
const scheduler = require('./scheduler');
const { getRegistrationSummary, searchPlayer, getCountdown, getPendingItems, getScoreSimulation, refreshCompetitionData } = require('./competition-handler');
const { detectTierKeyword, getIntensityRecommendation } = require('./intensity-handler');
const { detectKeywordReply, buildReplyMessage } = require('./keyword-reply-handler');
const { processTradeImage, updateLastReason, getOpenTrades } = require('./trade-handler');
const { getTournamentStatus, formatStatusText, formatStatusFlex } = require('./tournament-handler');
const { getGroupId } = require('./group-store');
const { detectSummon, getSummonReply } = require('./summon-handler');

const required = ['LINE_CHANNEL_SECRET', 'LINE_CHANNEL_ACCESS_TOKEN'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`❌ 缺少必要環境變數：${key}`);
    process.exit(1);
  }
}

const config = { channelSecret: process.env.LINE_CHANNEL_SECRET };
const clientConfig = { channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN };
const client = new messagingApi.MessagingApiClient(clientConfig);
const app = express();

// 情境文案
const WELCOME_MESSAGE = `嘿，你終於來了！

我是 ClubOS 助理，曜日羽球團的隨行系統。不管你是剛拿到獵人執照的新人，還是老面孔回來刷分，這裡都是你的指揮部。

我能幫你查積分、確認活動時間、了解等級制度——白金到青銅，每一分都有紀錄。

有任何問題，直接開口就好 🏸`;

const GROUP_JOIN = `ClubOS 助理上線。
代號庫洛洛，負責資料查詢與賽事通報。
@我 或輸入 / 指令都能叫我，不需要的時候我不說話。`;

const UNAUTHORIZED = `這個指令需要幹部權限，你目前沒有執行資格。需要協助的話可以私訊我，我幫你轉達。`;

const RATE_LIMITED = `指令太密集了，旅團不接受車輪戰。稍等 30 秒再試一次。`;

const MENTION_HELP = `叫我有什麼事嗎？可以問我：
• /積分 查個人積分
• /排程 查近期場次
• /出席 查出席紀錄
• /等級 查目前等級`;

const COMMAND_TO_CLAUDE = new Set(['/積分', '/排程', '/出席', '/等級', '/狀態', '/報表', '/廣播', '/財務', '/繳費']);

app.post('/webhook', middleware(config), async (req, res) => {
  res.status(200).end();

  const events = req.body.events || [];

  for (const event of events) {
    // 群組加入事件
    if (event.type === 'join') {
      try {
        await client.replyMessage({
          replyToken: event.replyToken,
          messages: [{ type: 'text', text: GROUP_JOIN }],
        });
        console.log(`加入群組，已發送上線訊息，groupId=${event.source.groupId || event.source.roomId}`);
      } catch (err) {
        console.error('群組上線訊息發送失敗：', err.message);
      }
      continue;
    }

    // 好友加入事件
    if (event.type === 'follow') {
      try {
        await client.replyMessage({
          replyToken: event.replyToken,
          messages: [{ type: 'text', text: WELCOME_MESSAGE }],
        });
        console.log('新好友加入，已發送歡迎訊息');
      } catch (err) {
        console.error('歡迎訊息發送失敗：', err.message);
      }
      continue;
    }

    // 圖片訊息：只處理 ADMIN 私訊，做截圖記帳
    if (event.type === 'message' && event.message.type === 'image') {
      const userId = event.source.userId;
      const isGroup = event.source.type === 'group' || event.source.type === 'room';
      if (isGroup) continue;
      if (userId !== ADMIN_USER_ID) continue;

      const replyToken = event.replyToken;
      const messageId = event.message.id;
      console.log(`[trade] 收到 ADMIN 圖片，messageId=${messageId}`);

      try {
        const reply = await processTradeImage(messageId, process.env.LINE_CHANNEL_ACCESS_TOKEN);
        await client.replyMessage({
          replyToken,
          messages: [{ type: 'text', text: reply }],
        });
        console.log(`[trade] 已回覆交易確認`);
      } catch (err) {
        console.error('[trade] 處理失敗：', err.message);
        try {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: `⚠️ 截圖記帳失敗：${err.message}` }],
          });
        } catch {}
      }
      continue;
    }

    if (event.type !== 'message' || event.message.type !== 'text') continue;

    const rawMessage = event.message.text;
    const replyToken = event.replyToken;
    const userId = event.source.userId;
    const isGroup = event.source.type === 'group' || event.source.type === 'room';

    console.log(`收到訊息 [${isGroup ? 'group' : 'DM'}][${userId}]：${rawMessage}`);

    // 召喚語：群組與私訊皆可觸發，固定格式回覆
    const summonGroupName = detectSummon(rawMessage.trim());
    if (summonGroupName) {
      try {
        const reply = await getSummonReply(summonGroupName);
        await client.replyMessage({ replyToken, messages: [{ type: 'text', text: reply }] });
        console.log(`[summon] ${rawMessage.trim()} → ${summonGroupName}`);
      } catch (err) {
        console.error('[summon] 失敗：', err.message);
        try { await client.replyMessage({ replyToken, messages: [{ type: 'text', text: '目前查無名單' }] }); } catch {}
      }
      continue;
    }

    // 群組靜默模式：只有被 @mention 才回應，其餘全部靜默
    if (isGroup) {
      const mentionees = event.message.mention?.mentionees || [];
      const isBotMention = mentionees.some(m => m.type === 'user' && m.isSelf === true);
      const isTextMention = rawMessage.includes('@ClubOS助理') || rawMessage.includes('@庫洛洛') || rawMessage.includes('@金-富力士');
      const isMention = isBotMention || isTextMention;
      if (!isMention) {
        console.log(`[群組靜默] 未被 @mention，略過：${rawMessage.substring(0, 30)}`);
        continue;
      }
      console.log(`[群組觸發] mention(bot:${isBotMention},text:${isTextMention}) raw=${rawMessage.substring(0, 50)}`);
    }

    // 清理 @mention 前綴（字串比對 + mention 物件位置）
    let userMessage = rawMessage;
    if (isGroup && event.message.mention?.mentionees?.length > 0) {
      const sorted = [...event.message.mention.mentionees].sort((a, b) => b.index - a.index);
      for (const m of sorted) {
        userMessage = userMessage.slice(0, m.index) + userMessage.slice(m.index + m.length);
      }
    }
    userMessage = userMessage
      .replace(/@ClubOS助理/g, '')
      .replace(/@庫洛洛/g, '')
      .replace(/@金-富力士/g, '')
      .trim();

    const hadMention = rawMessage !== userMessage || (event.message.mention?.mentionees?.length > 0);
    const isSlashCommand = userMessage.startsWith('/');

    // 群組 Rate Limit 檢查
    if (isGroup) {
      const groupId = event.source.groupId || event.source.roomId;
      console.log(`[group] source groupId: ${groupId}`);

      // 冷卻中靜默忽略
      if (isCoolingDown(groupId)) {
        console.log(`群組 ${groupId} 冷卻中，忽略訊息`);
        continue;
      }

      const rateCheck = checkRateLimit(userId, groupId);
      if (!rateCheck.allowed) {
        if (rateCheck.reason === 'user_min' || rateCheck.reason === 'group_min') {
          // 短時頻率過高，靜默忽略
          console.log(`Rate limit 靜默 [${rateCheck.reason}] user:${userId}`);
          continue;
        }
        if (rateCheck.reason === 'user_hour') {
          // 使用者小時上限，回覆提示
          try {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: RATE_LIMITED }],
            });
          } catch (err) {
            console.error('Rate limit 回覆失敗：', err.message);
          }
          continue;
        }
        if (rateCheck.reason === 'group_hour') {
          // 群組小時上限，觸發冷卻
          setCooldown(groupId, 15);
          console.log(`群組 ${groupId} 觸發自動冷卻 15 分鐘`);
          continue;
        }
      }
    }

    // 私訊 rate limit
    if (!isGroup) {
      const dmMinCount = checkRateLimit(userId, 'dm-global');
      if (!dmMinCount.allowed) {
        console.log(`[私訊限流] ${dmMinCount.reason} user:${userId}`);
        if (dmMinCount.reason === 'user_hour') {
          try {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '你今天問太多了，休息一下再來吧 🏸' }],
            });
          } catch {}
        }
        continue;
      }
    }

    try {
      // 純 @mention 無後續文字，回覆引導訊息
      if (hadMention && !userMessage) {
        await client.replyMessage({
          replyToken,
          messages: [{ type: 'text', text: MENTION_HELP }],
        });
        continue;
      }

      // ADMIN 私訊：截圖記帳的文字指令（理由：/ 持股）
      if (!isGroup && userId === ADMIN_USER_ID) {
        const reasonMatch = userMessage.match(/^理由[：:]\s*(.+)$/);
        if (reasonMatch) {
          try {
            const updated = await updateLastReason(reasonMatch[1].trim());
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: `✅ 已更新進場理由\n${updated.stock_name || '—'} ${updated.stock_code || '—'}\n理由：${updated.reason}` }],
            });
          } catch (err) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: `⚠️ 更新理由失敗：${err.message}` }],
            });
          }
          continue;
        }

        if (userMessage.trim() === '推曜日盃') {
          try {
            const groupId = getGroupId('曜日盃TWO籌備');
            if (!groupId) {
              await client.replyMessage({
                replyToken,
                messages: [{ type: 'text', text: '⚠️ 找不到曜日盃TWO籌備群組 ID，請確認 data/groups.json 設定。' }],
              });
              continue;
            }
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '⏳ 正在讀取各球團報名狀態...' }],
            });
            const results = await getTournamentStatus();
            const flexMsg = formatStatusFlex(results);
            await client.pushMessage({ to: groupId, messages: [flexMsg] });
            console.log(`[tournament] 已推送報名狀態（Flex）至群組 ${groupId}`);
          } catch (err) {
            console.error('[tournament] 推送失敗：', err.message);
          }
          continue;
        }

        if (userMessage.trim() === '查曜日盃') {
          try {
            const results = await getTournamentStatus();
            const statusText = formatStatusText(results);
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: statusText }],
            });
          } catch (err) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: `⚠️ 讀取失敗：${err.message}` }],
            });
          }
          continue;
        }

        if (userMessage.trim() === '持股') {
          try {
            const reply = await getOpenTrades();
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: reply }],
            });
          } catch (err) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: `⚠️ 持股查詢失敗：${err.message}` }],
            });
          }
          continue;
        }
      }

      // ADMIN 群組專用：取得當前群組 ID
      if (isGroup && userId === ADMIN_USER_ID && userMessage.trim() === '取得群組ID') {
        const groupId = event.source.groupId || event.source.roomId || '無法取得';
        try {
          await client.pushMessage({ to: ADMIN_USER_ID, messages: [{ type: 'text', text: `[群組ID]\n${groupId}` }] });
          await client.replyMessage({ replyToken, messages: [{ type: 'text', text: '已傳到你的私訊 ✅' }] });
        } catch (err) {
          await client.replyMessage({ replyToken, messages: [{ type: 'text', text: `⚠️ ${err.message}` }] });
        }
        continue;
      }

      const parsed = parseCommand(userMessage, userId);

      if (parsed.isCommand) {
        if (!parsed.authorized) {
          if (isGroup) continue;
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: UNAUTHORIZED }],
          });
          continue;
        }

        if (parsed.command === '/help') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: getHelpText(parsed.role) }],
          });
          continue;
        }

        if (parsed.command === '/myid') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: `你的 LINE User ID：\n${userId}` }],
          });
          continue;
        }

        if (parsed.command === '/設定幹部') {
          const mentionees = event.message.mention?.mentionees || [];
          if (mentionees.length === 0) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '請在群組中 @ 要設定的幹部，例如：\n/設定幹部 @小安 @阿樂' }],
            });
            continue;
          }
          const results = [];
          for (const m of mentionees) {
            if (m.type !== 'user' || !m.userId) continue;
            try {
              const profile = await client.getProfile(m.userId);
              const res = addModerator(m.userId, profile.displayName);
              results.push(res.message);
            } catch {
              results.push(`無法取得用戶資料（可能未加 Bot 好友）`);
            }
          }
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: results.join('\n') }],
          });
          continue;
        }

        if (parsed.command === '/移除幹部') {
          const keyword = parsed.args.trim();
          if (!keyword) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '請輸入要移除的幹部暱稱，例如：\n/移除幹部 小安' }],
            });
            continue;
          }
          const res = removeModerator(keyword);
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: res.message }],
          });
          continue;
        }

        if (parsed.command === '/幹部名單') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: getModeratorList() }],
          });
          continue;
        }

        if (parsed.command === '/派遣') {
          const dispatchInfo = parseDispatch(parsed.args);
          if (!dispatchInfo.agent) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '無法識別 Agent 名稱，可用：酷拉皮卡 / 雷歐力 / 奇犽 / 小傑' }],
            });
            continue;
          }
          const result = await dispatch(dispatchInfo.agent, dispatchInfo.task);
          const reply = result.success
            ? `${dispatchInfo.agent.color} ${dispatchInfo.agent.desc}已完成：\n\n${result.result}`
            : `${dispatchInfo.agent.color} 執行失敗：${result.error}`;
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply.length > 4900 ? reply.substring(0, 4900) + '\n\n（訊息過長，已截斷）' : reply }],
          });
          continue;
        }

        // 賽事查詢指令
        if (parsed.command === '/報名進度') {
          const forceRefresh = parsed.args.includes('更新');
          const reply = await getRegistrationSummary(forceRefresh);
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          continue;
        }

        if (parsed.command === '/查選手') {
          if (!parsed.args.trim()) {
            await client.replyMessage({
              replyToken,
              messages: [{ type: 'text', text: '請輸入選手名稱，例如：\n/查選手 湯包' }],
            });
            continue;
          }
          const reply = await searchPlayer(parsed.args.trim());
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          continue;
        }

        if (parsed.command === '/賽事倒數') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: getCountdown() }],
          });
          continue;
        }

        if (parsed.command === '/待補強') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: getPendingItems() }],
          });
          continue;
        }

        if (parsed.command === '/積分試算') {
          const reply = getScoreSimulation(parsed.args.trim() || null);
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          continue;
        }

        // 財務指令權限控制
        if ((parsed.command === '/財務' || parsed.command === '/繳費') && parsed.role !== 'ADMIN') {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: '💰 財務查詢僅限團長使用。如需了解個人繳費狀態，請私訊團長。' }],
          });
          continue;
        }

        if (COMMAND_TO_CLAUDE.has(parsed.command)) {
          const reply = await askClaude(userMessage, { isGroup, role: parsed.role });
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          continue;
        }

        if (isGroup) continue;
        await client.replyMessage({
          replyToken,
          messages: [{ type: 'text', text: '指令不存在，輸入 /help 查看可用指令' }],
        });

      } else {
        if (isGroup) {
          // 群組 @mention 對話：不帶歷史，精簡回應
          const kwRule = detectKeywordReply(userMessage);
          if (kwRule) {
            await client.replyMessage({ replyToken, messages: [buildReplyMessage(kwRule)] });
            console.log(`群組關鍵字回覆 [${kwRule.id}]`);
            continue;
          }
          // 曜日盃報名狀態：live 資料攔截，不走 Claude
          if (userMessage === '曜日盃') {
            const results = await getTournamentStatus();
            await client.replyMessage({ replyToken, messages: [{ type: 'text', text: formatStatusText(results) }] });
            console.log(`[tournament] 群組查詢曜日盃報名狀態`);
            continue;
          }
          const tierTarget = detectTierKeyword(userMessage);
          const intensityReply = tierTarget ? await getIntensityRecommendation(tierTarget) : null;
          const reply = intensityReply || await askClaude(userMessage, { isGroup: true });
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          console.log(`群組已回覆：${reply.substring(0, 50)}...`);
        } else {
          // 私訊：帶歷史紀錄，依角色分流
          const kwRule = detectKeywordReply(userMessage);
          if (kwRule) {
            await client.replyMessage({ replyToken, messages: [buildReplyMessage(kwRule)] });
            console.log(`私訊關鍵字回覆 [${kwRule.id}]`);
            continue;
          }
          // 曜日盃報名狀態：live 資料攔截，不走 Claude
          if (userMessage === '曜日盃') {
            const results = await getTournamentStatus();
            await client.replyMessage({ replyToken, messages: [{ type: 'text', text: formatStatusText(results) }] });
            console.log(`[tournament] 私訊查詢曜日盃報名狀態`);
            continue;
          }
          const tierTarget = detectTierKeyword(userMessage);
          const intensityReply = tierTarget ? await getIntensityRecommendation(tierTarget) : null;
          const userRole = getRole(userId);
          const history = getHistory(userId);
          addMessage(userId, 'user', userMessage);
          const reply = intensityReply || await askClaude(userMessage, { history, isGroup: false, role: userRole });
          addMessage(userId, 'assistant', reply);
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: reply }],
          });
          console.log(`私訊已回覆：${reply.substring(0, 50)}...`);
        }
      }

    } catch (err) {
      console.error('處理訊息失敗：', err.message);
      // 群組靜默失敗，私訊回覆友善提示
      if (!isGroup) {
        try {
          await client.replyMessage({
            replyToken,
            messages: [{ type: 'text', text: '系統暫時無法處理你的請求，請稍後再試。' }],
          });
        } catch (replyErr) {
          console.error('錯誤回覆發送失敗：', replyErr.message);
        }
      }
    }
  }
});

// 場次資料：定時從 LineChillBot API 拉取
const { getSessions, refreshFromAPI } = require('./sessions-store');

const REFRESH_INTERVAL = 5 * 60 * 1000;
setInterval(() => {
  refreshFromAPI().catch(() => {});
}, REFRESH_INTERVAL);

const COMPETITION_REFRESH = 30 * 60 * 1000;
setInterval(() => {
  refreshCompetitionData().catch(() => {});
}, COMPETITION_REFRESH);

const { refreshFinance, refreshMonthlyFinance } = require('./finance-handler');
const FINANCE_REFRESH = 60 * 60 * 1000;
setInterval(() => {
  refreshFinance().catch(() => {});
  refreshMonthlyFinance().catch(() => {});
}, FINANCE_REFRESH);

app.get('/api/sessions', (req, res) => {
  const token = req.headers['x-api-token'];
  if (token !== process.env.CHILLBOT_API_TOKEN) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const { sessions, updatedAt } = getSessions();
  res.json({ sessions, updatedAt });
});

// 代理轉發 API：供 LineChillBot 轉發使用者訊息
const _CLUBOS_API_TOKEN = process.env.CLUBOS_API_TOKEN;

app.post('/api/chat', express.json(), async (req, res) => {
  // 若 Render 未設定 CLUBOS_API_TOKEN，整個端點停用，防止無驗證公開
  if (!_CLUBOS_API_TOKEN) {
    return res.status(503).json({ error: 'endpoint disabled: CLUBOS_API_TOKEN not configured' });
  }
  const token = req.headers['x-api-token'];
  if (!token || token !== _CLUBOS_API_TOKEN) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const { userId, message, displayName, isGroup: reqIsGroup, source } = req.body;
  if (!userId || !message) {
    return res.status(400).json({ error: 'missing userId or message' });
  }
  if (typeof message !== 'string' || message.length > 100) {
    return res.json({ reply: '你的訊息超過我的念能力解析上限了 🧠\n100 字以內重新來過。' });
  }

  // Rate limit：曜日助理 proxy 路徑
  const proxyRl = checkRateLimit(userId, reqIsGroup ? `proxy-group:${userId}` : 'proxy-dm-global');
  if (!proxyRl.allowed) {
    return res.json({ reply: '訊息太密集了，稍等一下再問 🏸' });
  }

  const proxySource = source || 'official';
  console.log(`[proxy] 收到轉發 [${reqIsGroup ? 'group' : 'DM'}][${proxySource}][${userId}]：${message.substring(0, 50)}`);

  try {
    const kwRule = detectKeywordReply(message);
    if (kwRule) {
      console.log(`[proxy] 關鍵字回覆 [${kwRule.id}]`);
      return res.json({ reply: kwRule.text });
    }
    const tierTarget = detectTierKeyword(message);
    const intensityReply = tierTarget ? await getIntensityRecommendation(tierTarget) : null;
    let reply;
    if (intensityReply) {
      reply = intensityReply;
      if (!reqIsGroup) {
        addMessage(userId, 'user', message);
        addMessage(userId, 'assistant', reply);
      }
    } else if (reqIsGroup) {
      reply = await askClaude(message, { isGroup: true, source: proxySource });
    } else {
      const userRole = getRole(userId);
      const history = getHistory(userId);
      addMessage(userId, 'user', message);
      reply = await askClaude(message, { history, isGroup: false, role: userRole, source: proxySource });
      addMessage(userId, 'assistant', reply);
    }
    res.json({ reply });
  } catch (err) {
    console.error('[proxy] 處理失敗：', err.message);
    res.status(500).json({ error: 'internal', reply: '系統暫時無法處理，請稍後再試。' });
  }
});


app.get('/', (req, res) => {
  res.send('ClubOS LINE Bot is running 🟢');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🎯 庫洛洛（Chrollo）LINE Bot 啟動`);
  console.log(`📡 伺服器運行中：http://localhost:${PORT}`);
  console.log(`🔗 Webhook 路徑：POST /webhook`);
  console.log(`🌐 已部署至雲端，等待 LINE Webhook 連線...\n`);
  scheduler.start();
  refreshFromAPI().then(() => console.log('[startup] 場次資料初始拉取完成')).catch(() => {});
  refreshCompetitionData().then(() => console.log('[startup] 賽事報名資料初始拉取完成')).catch(() => {});
  refreshFinance().then(() => console.log('[startup] 財務摘要初始拉取完成')).catch(() => {});
  refreshMonthlyFinance().then(() => console.log('[startup] 月報資料初始拉取完成')).catch(() => {});

  // 保活：每 10 分鐘 self-ping，防止 Render Free Tier 休眠
  const SELF_URL = 'https://clubos-line-bot.onrender.com/';
  setInterval(() => {
    fetch(SELF_URL).then(() => console.log('[keepalive] ping ok')).catch(() => {});
  }, 10 * 60 * 1000);
});
