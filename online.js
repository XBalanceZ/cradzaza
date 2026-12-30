(() => {
  const key = 'cradzaza.room';
  let session = null, state = null, busy = false, visible = false, queued = null, settingsRevision;
  const message = $('notice');

  async function pushSettings(patch) {
    const current = session;
    if (!current || !state?.display || !(state.you === -1 || state.isController)) return;
    try {
      const response = await fetch('/api/room', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...current, action: 'updateSettings', settings: patch }), signal: AbortSignal.timeout(8000)
      });
      const result = await response.json();
      if (session !== current) return;
      if (!response.ok) { message.textContent = result.error; return }
      settingsRevision = result.settingsRevision;
      if (state) state = { ...state, settings: result.settings, settingsRevision: result.settingsRevision };
      message.textContent = '';
    } catch { if (session === current) message.textContent = 'อัปเดตการตั้งค่าไม่สำเร็จ' }
  }
  function syncInputValue(id, value) {
    const el = $(id);
    if (!el || document.activeElement === el) return;
    const text = String(value);
    if (el.value !== text) el.value = text;
  }
  function applyRoomSettings(s) {
    if (!s?.settings) return;
    const cfg = s.settings;
    if (s.mode === 'ranks' && cfg.deckCount != null) syncInputValue('roomPacks', cfg.deckCount);
    else if (s.mode === 'spy') {
      if (cfg.durationMinutes != null) syncInputValue('spyMinutes', cfg.durationMinutes);
      if (cfg.voteMinutes != null) syncInputValue('spyVoteMinutes', cfg.voteMinutes);
    } else if (s.mode === 'undercover') {
      if (typeof cfg.withWhite === 'boolean') $('ucWhite').checked = cfg.withWhite;
      if (cfg.clueSeconds != null) syncInputValue('ucSeconds', cfg.clueSeconds);
      if (cfg.voteSeconds != null) syncInputValue('ucVoteSeconds', cfg.voteSeconds);
    } else if (s.mode === 'mouse') {
      if (cfg.hourSeconds != null) syncInputValue('mouseSeconds', cfg.hourSeconds);
      if (cfg.voteSeconds != null) syncInputValue('mouseVoteSeconds', cfg.voteSeconds);
      const map = [['mouseReaders', 'readerCount'], ['mouseSleepers', 'sleepyCount'], ['mouseGuards', 'guardCount'], ['mouseAccomplices', 'accompliceLimit']];
      for (const [elId, keyName] of map) {
        const el = $(elId);
        if (cfg[keyName] === null || cfg[keyName] === undefined) {
          if (keyName === 'readerCount' || keyName === 'sleepyCount') delete el.dataset.manual;
        } else {
          el.dataset.room = s.code;
          el.dataset.manual = 'true';
          if (el.options.length) syncInputValue(elId, cfg[keyName]);
          else el.dataset.pendingValue = String(cfg[keyName]);
        }
      }
    }else if(s.mode==='golf'){
      if(cfg.courseId!=null)syncInputValue('golfCourse',cfg.courseId);
      if(cfg.holeId!=null)syncInputValue('golfHole',cfg.holeId);
      if(cfg.windMode!=null)syncInputValue('golfWind',cfg.windMode);
      if(cfg.turnOrder!=null)syncInputValue('golfOrder',cfg.turnOrder);
      $('golfHoleRow').hidden=$('golfCourse').value!=='single';
    }
  }

  function updateCopyInvite() {
    $('copyInvite').hidden = state?.phase !== 'waiting' || $('qr').hidden;
  }
  async function showInvite(code) {
    const current = session;
    const canvas = $('qr'), hint = $('inviteHint');
    $('qrCodeLabel').textContent = code;
    canvas.hidden = true;
    updateCopyInvite();
    hint.textContent = 'กำลังสร้าง QR Code…';
    try {
      const response = await fetch('/api/room', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...current, action: 'invite' }), signal: AbortSignal.timeout(8000)
      });
      const { rows, url, error } = await response.json();
      if (session !== current || $('invite').hidden || state.code !== code) return;
      if (!response.ok) { hint.textContent = error; return }
      const ctx = canvas.getContext('2d'), scale = 12;
      canvas.width = canvas.height = (rows.length + 8) * scale;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000';
      rows.forEach((row, y) => [...row].forEach((cell, x) => {
        if (cell === '1') ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
      }));
      const copy = $('copyInvite');
      copy.textContent = 'คัดลอกลิงก์ห้อง';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(url);
          copy.textContent = 'คัดลอกแล้ว';
          setTimeout(() => { copy.textContent = 'คัดลอกลิงก์ห้อง' }, 1800);
        } catch {
          prompt('คัดลอกลิงก์เข้าห้อง', url);
        }
      };
      canvas.hidden = false;
      updateCopyInvite();
      hint.textContent = new URL(url).hostname !== location.hostname ? 'ให้เพื่อนเชื่อมต่อ Wi-Fi เดียวกัน' : 'สแกนแล้วใส่ชื่อของคุณ';
    } catch { if (session === current) hint.textContent = 'สร้าง QR Code ไม่สำเร็จ ใช้รหัสห้องด้านบนได้เลย' }
  }
  function cover() {
    if (state?.mode === 'mouse') showMouseCard(false);
    hideRole();
    hideWord();
    visible = false;
    $('private').hidden = true;
    $('private').replaceChildren();
    $('peek').textContent = 'เปิดดูไพ่ของฉัน';
    $('cover').hidden = false;
  }
  let stopEffect = () => { };
  function screenEffect(s, previous) {
    const card = $('liveCard');
    if (s.you !== -1 || s.phase !== 'playing') {
      stopEffect();
      return;
    }
    const start = previous?.phase !== 'playing';
    if (!start && previous.revealed === s.revealed && previous.shown === s.shown && (previous.history?.length === s.history?.length)
      && previous.names[previous.turn] === s.names[s.turn]) return;
    stopEffect();
    if (!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('span');
    layer.className = 'shuffle liveFx';
    layer.setAttribute('aria-hidden', 'true');
    const back = card.querySelector('.back');
    const face = $('liveFace');
    const phase = s.revealed ? 'opening' : start ? 'dealing' : 'passing';
    const ranks = s.mode === 'ranks';
    const duration = { opening: 1150, dealing: 1850, passing: ranks ? 850 : 600 }[phase];
    card.append(layer);
    card.classList.add(phase);
    const timer = setTimeout(() => stopEffect(), duration);
    stopEffect = () => {
      clearTimeout(timer);
      layer.remove();
      card.classList.remove(phase);
      stopEffect = () => { };
    };
    if (phase === 'dealing') {
      animateShuffle(layer, back, ranks, duration);
    } else if (phase === 'opening') {
      const copy = back.cloneNode(true);
      copy.hidden = false;
      layer.append(copy);
      copy.animate([{ transform: 'perspective(900px) rotateY(0deg)' },
      { transform: 'perspective(900px) scale(1.06) rotateY(-90deg)', opacity: 0 }],
        { duration: 260, easing: 'ease-in', fill: 'forwards' });
      scatterStars(layer, 330);
    } else if (ranks) {
      animateShuffle(layer, back, true, duration);
    } else if (!face.hidden) {
      const outgoing = face.cloneNode(true);
      outgoing.removeAttribute('id');
      outgoing.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
      outgoing.classList.add('outgoing');
      layer.append(outgoing);
    }
  }
  function renderRankHolders(s) {
    const panel = $('rankHolders'), list = $('holderList');
    panel.hidden = s.mode !== 'ranks' || s.you !== -1 || s.phase !== 'playing';
    if (panel.hidden) { list.replaceChildren(); return }
    const game = games.ranks;
    const rows = game.specialRanks.map(rank => {
      const entry = s.holders?.[rank];
      const card = entry ? game.cards[entry.id] : game.cards.find(c => c.rank === rank);
      const row = document.createElement('li');
      const badge = document.createElement('i');
      badge.textContent = rank + (entry ? card.suit : '');
      if (entry && card.y) badge.className = 'redSuit';
      const label = document.createElement('small');
      label.textContent = card.title;
      const name = document.createElement('b');
      name.textContent = entry?.name ?? 'ยังไม่มีผู้ถือ';
      row.classList.toggle('vacant', !entry);
      row.append(badge, label, name);
      return row;
    });
    list.replaceChildren(...rows);
  }
  function renderDisplay(s, previous) {
    screenEffect(s, previous);
    const screen = s.you === -1, active = s.display && s.phase === 'playing';
    const mine = s.turn === s.you;
    $('table').classList.toggle('live', !!active);
    $('table').classList.toggle('bigScreen', screen);
    $('roomRules').hidden = false;
    $('stageLive').hidden = !active;
    $('depart').textContent = screen ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('pass').hidden = !active || (!screen && !mine) || !s.revealed;
    const screenDraw = screen && s.mode === 'ranks';
    $('liveCard').disabled = !active || !(mine || screenDraw) || s.revealed;
    const card = active && s.shown != null ? games[s.mode].cards[s.shown] : null;
    renderRankFace($('liveFace'), card);
    $('liveFace').hidden = !card;
    $('liveCard').querySelector('.back').hidden = !!card;
    $('liveKind').textContent = card ? games[s.mode].kind(card) : '';
    $('liveTitle').textContent = card?.n || '';
    $('liveText').textContent = card?.t || '';
    $('liveRule').textContent = card ? games[s.mode].hint(card) : '';
    if (!active) return;
    const name = s.names[s.turn];
    $('roomStatus').textContent = (mine ? 'ตาของคุณ · ' : 'ตาของ ') + name;
    $('cue').textContent = s.revealed ? (screen ? 'เปิดไพ่แล้ว' : mine ? 'ไพ่ของคุณกำลังแสดงบนจอกลาง' : 'ดูไพ่บนจอกลาง') :
      screenDraw ? 'แตะไพ่ที่นี่หรือจั่วจากมือถือ' :
        mine ? 'แตะไพ่เพื่อเปิดให้ทุกคนเห็นบนจอกลาง' : 'รอ ' + name + ' แตะไพ่บนมือถือ';
    $('liveFace').classList.toggle('gold', !!card?.y);
    $('pass').textContent = !s.leftCount ? 'จบรอบ' : s.names.length === 1 ? 'ใบถัดไป →' : 'ส่งคิวให้ ' + s.names[(s.turn + 1) % s.names.length] + ' →';
    $('roomTitle').textContent = games[s.mode].title + '　·　เหลือ ' + s.leftCount + ' ใบ';
  }
  let clockEnd = 0;
  const names = new Map();
  const reasons = {
    spyRemoved: 'นำสายลับออกจากห้อง', caught: 'จับสายลับได้', wrongAccusation: 'จับผิดคน', correctGuess: 'สายลับทายถูก',
    wrongGuess: 'สายลับทายผิด', survived: 'สายลับรอดจากการโหวต'
  };
  function resultText(s, result) {
    const place = s.locations.find(l => l.id === result.locationId);
    return reasons[result.reason] + ' · สายลับ ' + (names.get(result.spyId) ?? result.spyName ?? result.spyId) + ' · ' + place.name;
  }
  function clockText() {
    const seconds = Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000));
    return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function updateClock() {
    if (state?.mode === 'dm' && !$('dmKillClock').hidden && state.deadline) {
      const text = clockText();
      if ($('dmKillClock').textContent !== text) $('dmKillClock').textContent = text;
      return;
    }
    if (state?.mode === 'dm' && ['sleep', 'discussion'].includes(state.stage) && state.deadline) {
      const text = clockText();
      if ($('dmClock').textContent !== text) $('dmClock').textContent = text;
      return;
    }
    if (state?.mode === 'mouse') {
      if (state.stage === 'vote') {
        $('mouseVoteTime').textContent = clockText();
      }
      if (state.stage === 'night' && performance.now() >= clockEnd) {
        if (!$('mousePeek').disabled) expireMouseCard();
        $('mouseInsight').textContent = '';
        $('mouseInspect').hidden = $('mouseRecruit').hidden = true;
      }
      if (state.you === -1 && state.stage === 'night') {
        const left = clockEnd - performance.now();
        $('mouseTime').textContent = clockText();
        const tailMs = (7.5 - mouseVoice.currentTime) * 1000;
        if (closingCuePending && mouseVoice.paused && mouseVoice.currentTime >= 5 && left <= tailMs + 2600) {
          closingCuePending = false;
          if (left > tailMs + 1100) playMouseCue(true);
        }
      }
      return;
    }
    if (state?.mode === 'undercover') return ucTick();
    if (state?.mode !== 'spy' || state.you !== -1 || !state.deadline) return;
    const text = clockText();
    if ($('spyClock').textContent !== text) $('spyClock').textContent = text;
  }
  setInterval(updateClock, 250);
  let flipAnimation = null;
  function hideRole() {
    flipAnimation?.cancel();
    flipAnimation = null;
    $('spyPeek').setAttribute('aria-pressed', 'false');
    $('spyBack').hidden = false;
    $('spySecretBody').hidden = true;
    $('spySecretBody').replaceChildren();
    $('spyGuessOptions').replaceChildren();
  }
  function placeSpyInvite(s) {
    const invite = $('invite');
    if (s?.you === -1 && s.phase === 'playing' && $('spyMenu').open) {
      if (invite.parentNode !== $('spyInviteSlot')) $('spyInviteSlot').append(invite);
    } else if (invite.parentNode !== $('table')) $('table').insertBefore(invite, $('members'));
  }
  $('spyMenu').onclose = () => placeSpyInvite(state);
  $('spyMenuOpen').onclick = () => {
    hideRole();
    $('switchGame').open = false;
    $('spyScores').before($('switchGame'));
    $('spyMenu').showModal();
    placeSpyInvite(state);
    $('spyMenu').scrollTop = 0;
  };
  for (const [id, target] of Object.entries({ spyRulesMenu: 'roomRules', spyHistoryMenu: 'logOpen', spyExitMenu: 'depart' })) {
    $(id).onclick = () => {
      $('spyMenu').close();
      $(target).click();
    };
  }
  addEventListener('blur', hideRole);

  function actionButton(label, run) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = run;
    return button;
  }
  function swapRole() {
    if (!$('spySecretBody').hidden) return hideRole();
    const role = state?.private;
    if (!role || document.hidden) return;
    const spy = role.role === 'spy';
    const title = document.createElement('strong');
    title.id = 'spyRole';
    title.textContent = spy ? (role.alias ?? 'คุณคือสายลับ') : 'พลเรือน · ' + role.job;
    const art = document.createElement('img');
    art.src = 'output/imagegen/spyfall/cropped/' + (spy ? 'spy' : role.jobId) + '.webp';
    art.alt = '';
    const detail = document.createElement('span');
    detail.textContent = spy ? 'ฟังคำตอบให้ดี คุณทายสถานที่ได้ครั้งเดียว' :
      'สถานที่ · ' + state.locations.find(l => l.id === role.locationId).name;
    const body = $('spySecretBody');
    const caption = document.createElement('span');
    caption.append(title, document.createElement('br'), detail);
    body.replaceChildren(art, caption);
    $('spyBack').hidden = true;
    $('spyPeek').setAttribute('aria-pressed', 'true');
    body.hidden = false;
    if (spy && ['asking', 'answering', 'finalVote'].includes(state.stage)) {
      const guesses = document.createElement('details'), label = document.createElement('summary');
      label.textContent = 'ทายสถานที่';
      guesses.append(label);
      for (const place of state.locations) {
        guesses.append(actionButton(place.name, () => {
          hideRole();
          if (confirm('ทายว่า “' + place.name + '” และจบรอบทันที?')) send('spyGuess', false, { locationId: place.id });
        }));
      }
      $('spyGuessOptions').append(guesses);
    }
  }
  $('spyPeek').onclick = async () => {
    const card = $('spyPeek');
    if (flipAnimation) return hideRole();
    if (!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return swapRole();
    const direction = $('spySecretBody').hidden ? 1 : -1;
    const turn = angle => 'perspective(1000px) rotateY(' + angle + 'deg)';
    const out = card.animate({ transform: [turn(0), turn(direction * 90)] },
      { duration: 150, easing: 'ease-in', fill: 'forwards' });
    flipAnimation = out;
    // A blur, menu or state update must never reveal the role later.
    await out.finished.catch(() => { });
    if (flipAnimation !== out) return;
    out.cancel();
    flipAnimation = null;
    swapRole();
    const incoming = card.animate({ transform: [turn(-direction * 90), turn(0)] },
      { duration: 190, easing: 'ease-out' });
    flipAnimation = incoming;
    await incoming.finished.catch(() => { });
    if (flipAnimation === incoming) flipAnimation = null;
  };

  function renderPhone(s) {
    hideRole();
    const panel = $('spyPhone'), actions = $('spyActions');
    actions.replaceChildren();
    panel.hidden = !s.private;
    if (!s.private) $('spyRetry').textContent = '';
    if (!s.private) return;
    const role = s.private;
    const others = s.players.filter(p => p.active && p.id !== s.you);
    if (s.stage !== 'finalVote' && role.canAccuse) {
      const group = document.createElement('details'), heading = document.createElement('summary');
      heading.textContent = 'กล่าวหาสายลับ';
      group.open = s.stage === 'finalVote';
      group.append(heading);
      for (const player of others) {
        group.append(actionButton(player.name, () => {
          if (confirm('กล่าวหา ' + player.name + ' และเปิดโหวต?')) send('spyAccuse', false, { targetId: player.id });
        }));
      }
      actions.append(group);
    }
    if (s.stage === 'finalVote' && role.canVote) {
      const group = document.createElement('details'), heading = document.createElement('summary');
      heading.textContent = 'โหวตรวม · เลือกผู้ต้องสงสัย';
      group.open = true;
      group.append(heading);
      for (const player of others) {
        group.append(actionButton(player.name, () => send('spyFinalVote', false, { targetId: player.id })));
      }
      group.append(actionButton('งดออกเสียง', () => send('spyFinalVote', false, { targetId: null })));
      actions.append(group);
    }
    if (s.stage === 'voting' && role.canVote) {
      for (const [label, agree] of [['เห็นด้วย', true], ['ไม่เห็นด้วย', false], ['งดออกเสียง', null]]) {
        actions.append(actionButton(label, () => send('spyVote', false, { agree })));
      }
    } else if (s.stage === 'voting' && s.vote) {
      actions.textContent = s.vote.targetId === s.you ? 'คุณถูกกล่าวหา จึงไม่มีสิทธิ์ลงเสียง' : 'ตอบแล้ว · รอผลโหวต';
    } else if (s.stage === 'finalVote' && s.vote && !role.canVote) {
      actions.textContent = 'โหวตแล้ว · รอผลรวม ' + s.vote.castCount + ' / ' + s.vote.eligibleCount;
    }
  }
  function renderSpy(s) {
    const host = s.you === -1, playing = s.phase === 'playing', end = s.phase === 'finished';
    const waiting = s.phase === 'waiting';
    const count = s.players.filter(p => !playing || p.active).length;
    for (const p of s.players) names.set(p.id, p.name);
    $('table').className = 'spyTable' + (host ? ' bigScreen' : '') + (playing ? ' inRound' : '') + (waiting ? ' lobbyWaiting' : '');
    const lobby = !host && waiting;
    $('table').classList.toggle('waitingRoom', lobby);
    $('table').classList.toggle('phone', !host);
    $('spyMenuOpen').hidden = false;
    $('spyManage').hidden = !host;
    $('spyExitMenu').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('spyHistoryMenu').hidden = !host;
    placeSpyInvite(s);
    renderPhone(s);
    for (const id of ['stageLive', 'mine', 'take', 'members', 'roomStatus', 'codeLabel']) $(id).hidden = true;
    $('spyBoard').hidden = lobby;
    $('spyFocus').hidden = false;
    if (lobby) {
      for (const id of ['members', 'roomStatus', 'codeLabel']) $(id).hidden = false;
      $('members').textContent = s.players.map(p => p.name + (p.id === s.you ? ' (คุณ)' : '')).join('　·　');
      $('roomStatus').textContent = 'รอเจ้าของห้องเริ่มเกม · ' + count + ' คน';
    }
    $('depart').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('roomRules').hidden = false;
    $('roomCode').textContent = lobby ? s.code : 'ห้อง ' + s.code;
    $('roomTitle').textContent = games.spy.title;
    $('roomTitle').hidden = !lobby && (!host || playing);
    if (host && $('invite').hidden) {
      $('invite').hidden = false;
      showInvite(s.code);
    }
    $('logOpen').hidden = !host;
    $('logOpen').textContent = 'ประวัติ · ' + s.history.length;
    $('logOpen').setAttribute('aria-label', 'ประวัติรอบ');
    if ($('roundLog').open) fillLog();
    $('begin').hidden = !host || playing;
    $('resetRoom').hidden = !host || waiting;
    $('begin').disabled = count < 3;
    $('begin').textContent = count < 3 ? 'ต้องมี 3 คน · รออีก ' + (3 - count) + ' คน' : end ? 'เล่นอีกรอบ' : 'เริ่มเกม';
    $('spyControls').hidden = !host && !s.isController || playing;
    $('spyCancel').hidden = $('resetRoom').hidden;
    $('spyDuration').hidden = playing;
    $('spyVoteDuration').hidden = playing;
    const preview = s.stage === 'preview';
    $('table').classList.toggle('preview', preview);
    $('spyStartTimer').hidden = !host || !preview;
    $('spyClock').hidden = !host || !playing || preview;
    $('table').classList.toggle('deciding', !!s.vote || s.stage === 'finalVote');
    updateClock();
    $('spyRound').textContent = s.phase === 'waiting' ? 'ห้องรอ' : 'รอบที่ ' + s.roundId;
    $('spyCount').textContent = (playing ? 'กำลังเล่น ' : 'พร้อมเล่น ') + count + ' คน · รอรอบหน้า ' + (s.players.length - count) + ' คน';
    $('spyCount').hidden = !host || playing;
    const showMembers = host && waiting && count > 0;
    $('spyMembers').hidden = !showMembers;
    $('spyMembers').textContent = showMembers ? s.players.map(p => p.name).join(' · ') : '';
    const result = end ? s.history.at(-1) : null;
    const spyArt = $('spyArt');
    // Use a public location illustration without revealing anyone's private job.
    const civilianArt = result?.winner === 'civilians'
      ? games.spy.locations.find(place => place.id === result.locationId).jobs[0].id : null;
    spyArt.src = 'output/imagegen/spyfall/cropped/' + (civilianArt || (result ? 'spy' : 'card-back')) + '.webp';
    spyArt.alt = result ? (civilianArt ? 'การ์ดฝ่ายพลเรือน' : 'การ์ดฝ่ายสายลับ') : '';
    spyArt.classList.toggle('winnerCard', !!result);
    let cue = host ? 'สแกน QR เข้าห้อง' : 'เข้าห้องแล้ว';
    if (host && !playing && !end && count < 3) cue = 'รออีก ' + (3 - count) + ' คน';
    let detail = host ? 'สแกน QR ด้วยมือถือคนละเครื่อง' : 'รอจอกลางเริ่มเกม';
    if (result) {
      cue = result.winner === 'spy' ? (result.spyAlias ?? 'สายลับ') + ' ชนะ' : 'พลเรือนชนะ';
      detail = resultText(s, result);
    } else if (preview) {
      cue = host ? 'ให้ทุกคนดูไพ่บนมือถือ' : 'แตะไพ่เพื่อดูบทบาท';
      detail = host ? 'เมื่อทุกคนพร้อม กดเริ่มจับเวลา ' + s.durationMinutes + ' นาที · โหวต ' + s.voteMinutes + ' นาที' : 'รอจอกลางเริ่มจับเวลา';
    } else if (s.stage === 'finalVote') {
      cue = 'หมดเวลาถาม · ทุกคนโหวตพร้อมกัน';
      detail = 'ลงคะแนนแล้ว ' + s.vote.castCount + ' / ' + s.vote.eligibleCount + ' คน · เลือกผู้ต้องสงสัยหรือ งดออกเสียง';
    } else if (s.vote) {
      cue = names.get(s.vote.accuserId) + ' เปิดโหวตจับ ' + names.get(s.vote.targetId);
      detail = 'ตอบแล้ว ' + s.vote.castCount + ' / ' + s.vote.eligibleCount + ' · ต้องเห็นด้วยทุกเสียง';
    } else if (playing) {
      cue = 'ถามตอบกันในวง';
      detail = '';
    }
    $('spyCue').textContent = cue;
    if (!host && playing && !s.private) {
      $('spyCue').textContent = 'รอรอบถัดไป';
      detail = 'คุณเข้ากลางรอบ จะได้รับบทบาทเมื่อเริ่มรอบใหม่';
    }
    $('spyDetail').textContent = detail;
    const rows = [...s.players].sort((a, b) => b.score - a.score).map(p => {
      const li = document.createElement('li'), score = document.createElement('b');
      const gain = result?.points[p.id];
      score.textContent = (result ? (gain === undefined ? 'ไม่ได้เล่น' : '+' + gain) + ' · รวม ' : '') + p.score + ' แต้ม';
      li.append(p.name + (p.id === s.you ? ' (คุณ)' : '') + (playing && !p.active ? ' (รอ)' : ''), score);
      return li;
    });
    $('spyScores').replaceChildren(...rows);
    $('spyResults').hidden = !result;
    $('spyFinalScores').replaceChildren(...(result ? rows.map(row => row.cloneNode(true)) : []));
    $('spyPlaces').querySelector('p').textContent = s.locations.map(l => l.name).join(' · ');
  }
  const roles = { civilian: 'คนส่วนใหญ่', undercover: 'Undercover', white: 'Mr. White' };
  function hideWord() {
    $('ucPeek').classList.remove('whiteCard');
    $('ucPeek').textContent = 'แตะดูคำลับ';
    $('ucPeek').setAttribute('aria-pressed', 'false');
  }
  $('ucPeek').onclick = () => {
    if (!state?.private || $('ucPeek').getAttribute('aria-pressed') === 'true') return hideWord();
    $('ucPeek').classList.toggle('whiteCard', state.private.word === null);
    $('ucPeek').textContent = state.private.word ?? 'ไม่มีคำ';
    $('ucPeek').append(Object.assign(document.createElement('small'), { textContent: 'แตะเพื่อซ่อน' }));
    $('ucPeek').setAttribute('aria-pressed', 'true');
  };
  $('ucPeek').onblur = hideWord;
  function ucTick() {
    if (state?.mode !== 'undercover') return;
    const timer = $('ucTime');
    const text = state.deadline && (state.you !== -1 || state.stage === 'clue' || state.stage === 'vote') ?
      Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000)) + ' วินาที' : '';
    if (timer.textContent !== text) timer.textContent = text;
  }
  document.addEventListener('click', event => {
    if (state?.mode === 'undercover' && !$('ucPeek').contains(event.target)) hideWord();
  });
  function renderUndercover(s) {
    const host = s.you === -1, canControl = host || !!s.isController, playing = s.phase === 'playing', result = s.result;
    const players = new Map(s.players.map(p => [p.id, p]));
    const name = id => players.get(id)?.name ?? result?.names[id] ?? 'ผู้เล่นที่ออกแล้ว';
    $('table').className = (host ? 'ucTable bigScreen' : 'ucTable') + (s.phase === 'waiting' ? ' lobbyWaiting' : '');
    for (const id of ['stageLive', 'mine', 'take', 'members', 'roomStatus', 'begin', 'logOpen']) $(id).hidden = true;
    $('roomRules').hidden = $('ucBoard').hidden = false;
    $('depart').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('resetRoom').hidden = !host || !playing;
    if (host && $('invite').hidden) {
      $('invite').hidden = false;
      showInvite(s.code);
    }
    hideWord();
    $('ucPeek').hidden = !s.private;
    $('table').classList.toggle('ucPlaying', playing);
    $('table').classList.toggle('started', host && playing);
    if (!host) $('roomTitle').textContent = 'Undercover';
    const list = $('ucList');
    if (list.dataset.phase !== s.phase || host) list.open = host || !playing;
    list.dataset.phase = s.phase;
    list.hidden = !!result || (host && playing);
    $('ucScores').hidden = false;
    $('ucSummary').textContent = 'ผู้เล่น · ' + s.players.length + ' คน';

    $('ucOption').hidden = $('ucDuration').hidden = !canControl || playing;
    const seconds = $('ucSeconds');
    const voteSeconds = $('ucVoteSeconds');
    if (canControl && playing) {
      seconds.value = s.clueSeconds;
      voteSeconds.value = s.voteSeconds;
    }
    const actions = $('ucActions'), cue = $('ucCue'), info = $('ucInfo');
    const guess = actions.querySelector('input');
    actions.replaceChildren();
    info.textContent = '';
    ucTick();
    const add = (text, run) => actions.append(actionButton(text, run));
    const main = (text, action) => add(text, () => send(action));
    const rows = $('ucRoster');
    rows.replaceChildren();
    const ranking = $('ucRanking');
    ranking.replaceChildren();
    function row(container, left, right) {
      const item = document.createElement('li'), value = document.createElement('b');
      value.textContent = right;
      item.append(left, value);
      container.append(item);
    }
    $('ucResults').hidden = !result;
    $('ucPoints').replaceChildren();
    if (result) {
      $('ucRetry').textContent = '';
      cue.textContent = roles[result.winner] + ' ชนะ';
      for (const [label, word] of [['คนส่วนใหญ่', result.majorityWord], ['Undercover', result.otherWord]]) {
        const pair = document.createElement('div'), value = document.createElement('strong');
        value.textContent = word;
        pair.append(label, value);
        info.append(pair);
      }
      const card = document.createElement('img');
      card.className = 'winnerCard';
      card.src = 'output/imagegen/undercover/' + (result.winner === 'white' ? 'mr-white' : result.winner) + '.webp';
      card.alt = 'การ์ดฝ่าย' + roles[result.winner];
      info.prepend(card);
      for (const [id, role] of Object.entries(result.roles)) {
        row(ranking, name(id), roles[role] + '  +' + result.points[id]);
      }
    }
    row(ranking, 'คะแนนสะสม', 'แต้ม');
    for (const p of [...s.players].sort((a, b) => b.score - a.score)) {
      const label = p.name + (p.id === s.you ? ' (คุณ)' : '');
      row(ranking, label, p.score + ' แต้ม');
      if (result) {
        const tr = $('ucPoints').insertRow();
        if (p.id === s.you) tr.className = 'self';
        const gain = result.points[p.id];
        for (const value of [label, roles[result.roles[p.id]] ?? 'ไม่ได้เล่น', gain === undefined ? '—' : '+' + gain, p.score]) {
          tr.insertCell().textContent = value;
        }
      }
    }
    const order = result ? [] : playing ? [...s.order, ...s.players.map(p => p.id).filter(id => !s.order.includes(id))] :
      s.players.map(p => p.id);
    for (const id of order) {
      const p = players.get(id);
      if (!p) continue;
      const index = s.order.indexOf(id);
      row(rows, (id === s.speakerId ? '▶ ' : '') + p.name + (id === s.you ? ' (คุณ)' : ''),
        !playing ? '' : s.waitingIds.includes(id) ? 'รอรอบหน้า' : !p.active ? 'ออกแล้ว' :
          s.stage === 'vote' && s.candidateIds.includes(id) ? 'ผู้ถูกเสนอชื่อ' :
            s.stage === 'clue' && index >= 0 ? (index < s.cluesDone ? '✓' : index === s.cluesDone ? 'กำลังใบ้' : 'คิว ' + (index + 1)) : 'ในเกม');
    }
    const vote = s.lastVote, last = $('ucLast'), announcement = $('ucAnnouncement');
    const voteKey = host && vote ? [s.code, s.roundId, vote.voteId].join('/') : '';
    const headline = vote?.targetId ? name(vote.targetId) + ' ถูกโหวตออก' : 'ไม่มีคนออก';
    const roleText = vote?.targetId ? roles[vote.role] : '';
    if (announcement.dataset.vote !== voteKey) {
      announcement.dataset.vote = voteKey;
      announcement.hidden = !voteKey;
      if (voteKey) {
        announcement.textContent = 'ผลโหวตล่าสุด';
        const title = document.createElement('strong');
        title.textContent = headline;
        announcement.append(title, roleText);
        setTimeout(() => {
          if (announcement.dataset.vote === voteKey) announcement.hidden = true;
        }, 3000);
      }
    }
    last.replaceChildren();
    if (vote && !result && !host) {
      const summary = document.createElement('strong');
      summary.textContent = headline + (roleText ? ' · ' + roleText : '');
      last.append('ผลโหวตล่าสุด', summary, Object.entries(vote.counts).map(([id, n]) => name(id) + ' ' + n).join(' · '));
    }
    if (!playing) {
      const game = games.undercover, white = $('ucWhite');
      const need = (canControl && white.checked ? game.minPlayersWithWhite : game.minPlayers) - s.players.length;
      if (!result) cue.textContent = 'เข้าห้องแล้ว ' + s.players.length + ' คน';
      if (canControl) {
        white.onchange = () => {
          pushSettings({ withWhite: white.checked });
          renderUndercover(state);
          if (state?.isController) renderRemote(state);
        };
      }
      if (host) {
        add(need > 0 ? 'รออีก ' + need + ' คน' : result ? 'เล่นอีกรอบ' : 'เริ่มเกม', () => {
          if (seconds.reportValidity() && voteSeconds.reportValidity()) {
            send('start', false, { withWhite: white.checked, clueSeconds: seconds.valueAsNumber, voteSeconds: voteSeconds.valueAsNumber });
          }
        });
        actions.lastElementChild.disabled = need > 0;
      } else if (!result) actions.textContent = 'รอจอกลางเริ่มเกม';
      return;
    }
    if (!s.private) info.textContent = s.waitingIds.includes(s.you) ? 'รอเข้าร่วมรอบหน้า' : host ? '' : 'คุณออกแล้ว · รอรอบหน้า';
    const prefix = s.runoff ? 'รอบตัดสิน · ' : '';
    switch (s.stage) {
      case 'preview':
        cue.textContent = host ? 'ทุกคนกำลังดูคำลับ' : s.private ? 'ไพ่ของคุณ' : 'กำลังแจกไพ่';
        if (host) main('เริ่มใบ้คำ', 'startClues');
        break;
      case 'clue':
        cue.textContent = host ? 'ตาของ ' + name(s.speakerId) + ' ใบ้' : prefix + 'ถึงตา' + (s.you === s.speakerId ? 'คุณ' : name(s.speakerId)) + 'ใบ้';
        if (host || s.you === s.speakerId) main('ใบ้แล้ว · ส่งต่อ', 'clueDone');
        break;
      case 'discussion':
        cue.textContent = host ? 'ทุกคนกำลังปรึกษากัน' : prefix + 'คุยกันว่าใครน่าสงสัย';
        if (host) main('เปิดโหวต', 'startVote');
        break;
      case 'vote':
        cue.textContent = (host ? '' : prefix) + 'โหวตแล้ว ' + s.castCount + (host ? '/' : ' / ') + s.eligibleCount;
        if (s.private?.canVote) {
          for (const id of [...s.candidateIds, null]) {
            if (id === s.you) continue;
            const label = id ? 'โหวต ' + name(id) : 'งดออกเสียง';
            add(label, () => { if (confirm(label + '? เปลี่ยนไม่ได้')) send('vote', false, { targetId: id }) });
          }
        } else if (s.private) actions.textContent = 'โหวตแล้ว';
        break;
      case 'whiteGuess':
        cue.textContent = host ? 'Mr. White กำลังทายคำ' : 'Mr. White ทายคำส่วนใหญ่';
        if (s.private?.canGuess) {
          const input = guess ?? document.createElement('input');
          input.placeholder = 'ทายได้ครั้งเดียว';
          input.autocomplete = 'off';
          actions.append(input);
          add('ส่งคำตอบ', () => {
            const word = input.value.trim();
            if (word && confirm('ยืนยันคำตอบ “' + word + '” ?')) send('whiteGuess', false, { word });
          });
        }
    }
  }
  let presence = [];
  function listPlayers() {
    const screen = state.you === -1;
    const players = state.players ?? state.names.map((name, index) => ({ name, id: index }));
    $('controllerStatus').textContent = state.controllerName ? 'ผู้คุมจอกลาง: ' + state.controllerName : 'ยังไม่มีมือถือคุมจอกลาง';
    $('playerRows').replaceChildren(...players.map(({ name, active, id }, i) => {
      const row = document.createElement('div'), label = document.createElement('span');
      const isCtrl = name === state.controllerName;
      const isSelf = !screen && (state.players ? id === state.you : i === state.you);
      const status = document.createElement('small');
      status.textContent = (['🟢 ออนไลน์', '🟡 ไม่ตอบสนอง', '🔴 ออฟไลน์'][presence[i]] ?? 'กำลังตรวจสอบ') + (isCtrl ? ' · ผู้คุมจอกลาง' : '');
      label.append(name + (isSelf ? ' (คุณ)' : ''), document.createElement('br'), status);
      const controls = document.createElement('div');
      controls.className = 'playerRowActions';
      if (screen) {
        const toggleCtrl = actionButton(isCtrl ? 'ถอดสิทธิ์คุม' : 'ตั้งเป็นผู้คุม', () => {
          send('setController', false, { targetName: isCtrl ? null : name });
        });
        toggleCtrl.className = isCtrl ? 'ctrlRevoke' : 'ctrlGrant';
        controls.append(toggleCtrl);
      }
      if (!isSelf) {
        controls.append(actionButton('นำออก', () => {
          const warning = active ? ' ผู้เล่นจะเสียสิทธิ์เดิม และรอบอาจจบถ้าเข้าเงื่อนไขชนะ' : '';
          if (!confirm('นำ “' + name + '” ออกจากห้อง?' + warning)) return;
          $('managePlayers').close();
          send('removePlayer', false, { targetName: name });
        }));
      }
      row.append(label, controls);
      return row;
    }));
    if (!players.length) $('playerRows').textContent = 'ยังไม่มีผู้เล่น';
  }
  $('spyManage').onclick = () => {
    $('spyMenu').close();
    $('playerCount').click();
  };
  $('playerCount').onclick = () => {
    listPlayers();
    $('managePlayers').showModal();
    if (state?.isController && !busy) send('state');
  };
  const mouseVoice = $('mouseVoice');
  // Each hour recording has silence from 4.3s until the closing cue at 7.5s.
  // Hold there, then play the original tail against the server deadline.
  let closingCuePending = false;
  mouseVoice.ontimeupdate = () => {
    if (closingCuePending && mouseVoice.currentTime >= 5) mouseVoice.pause();
  };
  function clearMouse() {
    closingCuePending = false;
    $('mouseSettings').hidden = true;
    $('mouseDecision').hidden = $('mousePhone').hidden = true;
    $('mouseDecision').replaceChildren();
    $('mouseCue').textContent = $('mouseTime').textContent = $('mouseDetail').textContent = '';
    $('mouseRecruit').replaceChildren();
    $('mouseInspect').replaceChildren();
    $('mouseLetter').textContent = '';
    $('mouseRole').textContent = $('mouseTeam').textContent = '';
    $('mouseInsight').textContent = '';
    $('mousePortrait').removeAttribute('src');
    showMouseCard(false);
    mouseVoice.pause();
    mouseVoice.removeAttribute('src');
    mouseVoice.load();
    $('mouseBoard').hidden = true;
    $('mouseTest').hidden = true;
    $('mouseAudioStatus').textContent = '';
  }
  function playMouseCue(resume = false) {
    const testing = !$('mouseTest').hidden;
    const feedback = testing ? $('mouseTest') : $('mouseAudioStatus');
    if (!testing) feedback.textContent = '';
    if (!resume) mouseVoice.currentTime = 0;
    mouseVoice.play().catch(error => {
      if (error.name === 'AbortError') return;
      feedback.textContent = testing ? 'แตะเพื่อทดสอบเสียงอีกครั้ง' : 'เบราว์เซอร์ปิดกั้นเสียง กรุณาอนุญาตให้เว็บเล่นเสียง';
    });
  }
  $('mouseTest').onclick = () => {
    mouseVoice.src = 'audio/mouse/hour-1.m4a';
    playMouseCue();
  };
  let mouseFlip = null, mouseExpiry;
  function canOpenMouseCard(s) {
    return !!s?.private && s.stage !== 'sleep' &&
      (s.stage !== 'night' || ((s.hour === s.private.hour || s.hour === s.private.extraHour) && performance.now() < clockEnd));
  }
  function expireMouseCard() {
    $('mousePeek').disabled = true;
    showMouseCard(false);
    $('mousePeekLabel').textContent = 'หมดเวลาตื่น';
  }
  function showMouseCard(open) {
    mouseFlip?.cancel();
    mouseFlip = null;
    clearTimeout(mouseExpiry);
    if (open && !canOpenMouseCard(state)) return expireMouseCard();
    if (open && state.stage === 'night') {
      mouseExpiry = setTimeout(expireMouseCard, Math.max(0, clockEnd - performance.now()));
    }
    $('mouseSecret').hidden = !open;
    $('mousePeek').setAttribute('aria-expanded', String(open));
    $('mouseBack').hidden = open;
    $('mouseFace').hidden = !open;
    $('mousePeekLabel').textContent = open ? 'แตะเพื่อซ่อน' : 'แตะดูการ์ด';
  }
  function concealMouseCard() {
    if (state?.mode === 'mouse' && (mouseFlip || !$('mouseFace').hidden)) showMouseCard(false);
  }
  addEventListener('blur', concealMouseCard);
  addEventListener('pagehide', concealMouseCard);
  document.addEventListener('visibilitychange', () => { if (document.hidden) concealMouseCard() });
  document.addEventListener('click', e => { if (e.target.closest?.('#mobileTools')) concealMouseCard() });
  $('mousePeek').onclick = async () => {
    const card = $('mousePeek');
    const open = $('mouseFace').hidden;
    if (mouseFlip) return showMouseCard(false);
    if (!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return showMouseCard(open);
    const turn = angle => 'perspective(1000px) rotateY(' + angle + 'deg)';
    const edge = open ? 90 : -90;
    const out = card.animate({ transform: [turn(0), turn(edge)] }, { duration: 180, easing: 'ease-in', fill: 'forwards' });
    mouseFlip = out;
    await out.finished.catch(() => { });
    // Closing on blur or a phase change cancels any pending reveal.
    if (mouseFlip !== out) return;
    showMouseCard(open);
    const incoming = card.animate({ transform: [turn(-edge), turn(0)] }, { duration: 220, easing: 'ease-out' });
    mouseFlip = incoming;
    await incoming.finished.catch(() => { });
    if (mouseFlip === incoming) mouseFlip = null;
  };
  function renderMouseChoices(group, title, candidates, choose) {
    group.replaceChildren();
    group.hidden = !candidates.length;
    if (group.hidden) return;
    const heading = document.createElement('strong');
    heading.textContent = title;
    group.append(heading);
    for (const player of candidates) {
      group.append(actionButton(player.name, () => choose(player)));
    }
  }
  $('mouseTake').onclick = () => send('takeCheese');
  function renderMouseResult(s, active, decision) {
    const r = s.result;
    const thiefWon = r.stolen && !r.caught;
    const role = thiefWon ? 'thief' : 'villager';
    const make = (tag, text) => {
      const el = document.createElement(tag);
      if (text !== undefined) el.textContent = text;
      return el;
    };
    const card = make('img');
    card.className = 'winnerCard';
    card.src = 'output/imagegen/mouse/' + role + '.webp';
    card.alt = thiefWon ? 'การ์ดฝ่ายหนูขโมย' : 'การ์ดฝ่ายหนูทั่วไป';
    const summary = make('header');
    const title = make('h2', thiefWon ? 'หนูขโมยชนะ' : 'หนูทั่วไปชนะ');
    title.dataset.mouseRole = role;
    const voted = r.stolen && !r.removed;
    const ranked = active.slice().sort((a, b) => r.counts[b.id] - r.counts[a.id]);
    const top = ranked.length ? r.counts[ranked[0].id] : 0;
    const reason = r.removed ? 'หนูขโมยถูกนำออก' : !r.stolen ? 'ชีสยังอยู่' : r.caught ? 'จับหนูขโมยได้' :
      !top ? 'ไม่มีใครลงคะแนน' : ranked.length > 1 && r.counts[ranked[1].id] === top ? 'คะแนนเสมอ' : 'จับผิดคน';
    const status = make('div', reason);
    if (active.some(p => p.id === s.you)) {
      const won = r.winners.includes(s.you);
      const badge = make('strong', won ? 'คุณชนะ' : 'คุณแพ้');
      badge.dataset.mouseRole = won ? 'villager' : 'thief';
      status.prepend(badge);
    }
    summary.append(title, status);
    decision.append(card, summary);
    const panel = make('div');
    panel.className = 'mouseTally';
    const table = make('table');
    const heading = table.createTHead().insertRow();
    for (const label of ['ผู้เล่น', 'ฝ่าย', ...(voted ? ['เสียงที่ได้'] : [])]) heading.append(make('th', label));
    const body = table.createTBody();
    for (const player of ranked) {
      const id = player.id;
      const row = body.insertRow();
      const name = row.insertCell();
      name.textContent = player.name;
      if (id === s.you) {
        row.className = 'myVoteRow';
        name.append(make('small', ' (คุณ)'));
      }
      const team = row.insertCell();
      team.dataset.mouseRole = id === r.thief ? 'thief' : r.accomplices.includes(id) ? 'accomplice' : 'villager';
      team.textContent = id === r.thief ? 'หนูขโมย' : r.accomplices.includes(id) ? 'ลูกสมุน' : 'หนูทั่วไป';
      if (voted) {
        const count = row.insertCell();
        count.textContent = r.counts[id];
        if (top && r.counts[id] === top) count.className = 'mostVotes';
      }
    }
    panel.append(table);
    decision.append(panel);
    if (!active.some(p => p.id === r.thief)) summary.append(make('div', 'หนูขโมย · ' + r.thiefName));
    if (r.accomplice && !active.some(p => p.id === r.accomplice)) summary.append(make('div', 'ลูกสมุน · ' + r.accompliceName));
    if (s.you === -1) decision.append(actionButton('กลับห้องรอ', () => send('reset')));
  }
  function renderMouseActions(s, previous) {
    const personal = s.private;
    const active = s.players.filter(p => p.active);
    const others = active.filter(p => p.id !== s.you);
    const host = s.you === -1;
    const decision = $('mouseDecision');
    decision.replaceChildren();
    $('mousePhone').hidden = host || !!s.result || (!personal && s.phase !== 'waiting');
    $('mousePeek').disabled = !canOpenMouseCard(s);
    if (previous?.roundId !== s.roundId || previous?.stage !== s.stage || previous?.hour !== s.hour) {
      showMouseCard(false);
    }
    if ($('mousePeek').disabled) $('mousePeekLabel').textContent = s.phase === 'waiting' ? 'รอแจกการ์ด' : 'หลับตา';
    if (personal) {
      const role = personal.isAccomplice ? 'accomplice' : personal.extraHour ? 'sleepy' : personal.isReader ? 'letter' : personal.isGuard ? 'guard' : personal.isThief ? 'thief' : 'villager';
      const label = { sleepy: 'หนูขี้เซา', accomplice: personal.extraHour ? 'ลูกสมุน (หนูขี้เซา)' : personal.isGuard ? 'ลูกสมุน (หนูยาม)' : personal.isReader ? 'ลูกสมุน (จดหมายปริศนา)' : 'หนูลูกสมุน', letter: 'หนูจดหมายปริศนา', thief: 'หนูขโมย', guard: 'หนูยาม', villager: 'หนูทั่วไป' };
      $('mousePortrait').src = 'output/imagegen/mouse/' + role + '.webp';
      const roleName = document.createElement('span');
      roleName.dataset.mouseRole = role;
      roleName.textContent = label[role];
      const hours = personal.extraHour ? [personal.hour, personal.extraHour].sort((a, b) => a - b) : [personal.hour];
      $('mouseRole').replaceChildren(roleName, document.createElement('br'), 'เวลาตื่น · ตี ' + hours.join(' และตี '));
      $('mouseTeam').textContent = personal.recruitedIds?.length ? 'ลูกสมุนของคุณคือ ' + others.filter(p => personal.recruitedIds.includes(p.id)).map(p => p.name).join(' · ') :
        personal.thiefName ? 'หนูขโมยคือ ' + personal.thiefName :
          personal.isAccomplice ? 'เปิดการ์ดตอนเช้าเพื่อดูชื่อหนูขโมย' : '';
      $('mouseTake').hidden = !personal.canTake;
      const recruits = personal.canRecruit ? others.filter(p => personal.recruitIds.includes(p.id)) : [];
      renderMouseChoices($('mouseRecruit'), 'เลือกลูกสมุน · เลือกแล้ว ' + (personal.recruitedIds?.length ?? 0) + '/' + personal.accompliceLimit, recruits, player => {
        if (confirm('เลือก ' + player.name + ' เป็นลูกสมุน? ยืนยันแล้วเปลี่ยนไม่ได้')) {
          send('recruit', false, { targetId: player.id });
        }
      });
      if (personal.isGuard) {
        const choose = s.stage === 'preview' && personal.watchedName === null;
        renderMouseChoices($('mouseInspect'), 'เลือกเพื่อนที่จะเฝ้า 1 คน', choose ? others : [], player => {
          if (confirm('เฝ้า ' + player.name + ' คืนนี้? ยืนยันแล้วเปลี่ยนไม่ได้')) send('watch', false, { targetId: player.id });
        });
      } else renderMouseChoices($('mouseInspect'), 'ตื่นคนเดียว · ดูเวลาเพื่อน 1 คน', personal.canInspect ? others : [],
        player => send('inspectHour', false, { targetId: player.id }));
      const info = personal.inspection;
      $('mouseInsight').textContent = info ? others.find(p => p.id === info.id).name + ' · ตี ' + info.hour : '';
      if (personal.isGuard) {
        let clue = personal.watchedName ? 'คืนนี้เฝ้า ' + personal.watchedName : 'คืนนี้ไม่ได้เลือกคนเฝ้า';
        if ('sharedWake' in personal) {
          const outcome = personal.sharedWake === null ? 'ไม่มีข้อมูลการตื่น' : personal.sharedWake ? 'ตื่นพร้อมคนอื่น' : 'ตื่นคนเดียว';
          clue = personal.watchedName + ' · ' + outcome;
        }
        $('mouseInsight').textContent = clue;
      }
      const morning = s.stage === 'morning' || s.stage === 'vote';
      $('mouseLetter').textContent = !personal.isReader ? '' : personal.letter ?
        '✉ หนูขโมยอยู่ใน 3 คนนี้\n' + personal.letter.map(name => '• ' + name).join('\n') :
        morning ? 'ผู้เล่นเหลือไม่พอสำหรับจดหมาย' : 'เปิดการ์ดตอนเช้าเพื่ออ่านจดหมายปริศนา';
    }
    if (s.result) {
      renderMouseResult(s, active, decision);
    } else if (s.stage === 'vote') {
      const progress = document.createElement('h2');
      progress.textContent = 'โหวตแล้ว ' + s.castCount + '/' + s.eligibleCount;
      const timer = document.createElement('strong');
      timer.id = 'mouseVoteTime';
      decision.append(progress, timer);
      updateClock();
      if (personal?.canVote) {
        const choices = document.createElement('div');
        choices.className = 'mouseChoices';
        choices.setAttribute('role', 'group');
        choices.setAttribute('aria-label', 'โหวตจับหนูขโมย');
        renderMouseChoices(choices, 'เลือกผู้ต้องสงสัย 1 คน', others, player => {
          if (confirm('โหวตจับ ' + player.name + '? ยืนยันแล้วเปลี่ยนไม่ได้')) {
            send('vote', false, { targetId: player.id });
          }
        });
        decision.append(choices);
      }
    } else if (host && s.stage === 'preview') {
      decision.append(actionButton('ทุกคนพร้อม · สั่งหลับตา', () => send('startNight')));
    } else if (host && s.stage === 'morning') {
      decision.append(actionButton(s.cheesePresent ? 'เฉลยผล' : 'เปิดโหวตจับหนูขโมย', () => send('startVote')));
    }
    decision.hidden = !decision.childElementCount;
  }
  function sendMouseSettings() {
    pushSettings({
      hourSeconds: Number($('mouseSeconds').value),
      voteSeconds: Number($('mouseVoteSeconds').value),
      readerCount: Number($('mouseReaders').value),
      sleepyCount: Number($('mouseSleepers').value),
      guardCount: Number($('mouseGuards').value),
      accompliceLimit: Number($('mouseAccomplices').value)
    });
  }
  function updateMouseCounts(s, changed) {
    const size = s.players.length;
    let available = Math.max(0, size - 1);
    const ids = ['mouseReaders', 'mouseSleepers', 'mouseGuards'];
    if (changed) ids.unshift(...ids.splice(ids.indexOf(changed), 1));
    for (const id of ids) {
      const select = $(id);
      const automatic = select.dataset.manual !== 'true' || select.dataset.room !== s.code;
      if (select.dataset.room !== s.code) delete select.dataset.manual;
      select.dataset.room = s.code;
      const defaultCount = Number(id === 'mouseReaders' && size >= 5 || id === 'mouseSleepers' && size >= 7);
      const pending = select.dataset.pendingValue;
      delete select.dataset.pendingValue;
      const wanted = automatic ? defaultCount : Number(pending ?? select.value);
      const max = Math.max(0, size - 1);
      if (select.options.length !== max + 1) {
        select.replaceChildren();
        for (let i = 0; i <= max; i++)select.add(new Option(i + ' คน', i));
      }
      const count = Math.min(available, wanted);
      if (changed && count < wanted) select.dataset.manual = 'true';
      select.value = count;
      available -= count;
      select.onchange = () => {
        select.dataset.manual = 'true';
        updateMouseCounts(state, id);
        sendMouseSettings();
      };
    }
    const limit = $('mouseAccomplices');
    const max = Math.max(0, size - 1);
    if (limit.options.length !== max + 1 || limit.dataset.room !== s.code || limit.dataset.pendingValue !== undefined) {
      const pending = limit.dataset.pendingValue;
      delete limit.dataset.pendingValue;
      const wanted = limit.dataset.room === s.code && limit.dataset.manual === 'true' ? Number(pending ?? limit.value) : 1;
      if (limit.dataset.room !== s.code) delete limit.dataset.manual;
      limit.dataset.room = s.code;
      limit.replaceChildren();
      for (let i = 0; i <= max; i++)limit.add(new Option(i + ' คน', i));
      limit.value = Math.min(wanted, max);
      limit.onchange = () => { limit.dataset.manual = 'true'; sendMouseSettings() };
    }
    $('mouseRoleCounts').textContent = 'หนูขโมย 1 คน · หนูทั่วไป ' + available + ' คน';
  }
  function renderMouse(s, previous) {
    const host = s.you === -1, canControl = host || !!s.isController, waiting = s.phase === 'waiting', night = s.stage === 'night';
    const table = $('table');
    table.className = 'mouseTable ' + (host ? 'bigScreen' : 'phone') +
      (waiting ? ' mouseLobby lobbyWaiting' : ' mouseRound' + (host ? ' started' : '')) +
      (s.result ? ' mouseResult' : '');
    table.classList.toggle('mouseAction', host && ['preview', 'morning'].includes(s.stage));
    for (const id of ['stageLive', 'mine', 'take', 'logOpen']) $(id).hidden = true;
    $('roomRules').hidden = false;
    $('depart').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('members').hidden = !waiting || !host;
    $('members').textContent = s.players.map(p => p.name).join('　·　');
    $('roomStatus').hidden = host && !waiting;
    $('roomStatus').textContent = waiting ? (host ? 'เข้าห้องแล้ว ' + s.players.length + ' คน' : 'รอจอกลางเริ่มเกม') : '';
    $('begin').hidden = !host || !waiting;
    const need = games.mouse.minPlayers - s.players.length;
    $('begin').disabled = need > 0;
    $('begin').textContent = need > 0 ? 'ต้องมี ' + games.mouse.minPlayers + ' คน · รออีก ' + need + ' คน' : 'เริ่มเกม';
    $('resetRoom').hidden = !host || waiting;
    if (host && $('invite').hidden) showInvite(s.code);
    $('invite').hidden = !host;
    if (previous?.stage !== s.stage && (waiting || s.result || s.stage === 'vote')) clearMouse();
    $('mouseSettings').hidden = !canControl || !waiting;
    if (canControl && !$('mouseSeconds').options.length) {
      for (const seconds of games.mouse.durations) {
        $('mouseSeconds').add(new Option(seconds + ' วินาที', seconds));
      }
      for (const seconds of games.mouse.voteDurations) {
        $('mouseVoteSeconds').add(new Option(seconds + ' วินาที', seconds));
      }
      $('mouseVoteSeconds').value = games.mouse.defaultVoteSeconds;
    }
    if (canControl && waiting) {
      applyRoomSettings(s);
      updateMouseCounts(s);
    }
    if (canControl && s.hourSeconds) $('mouseSeconds').value = s.hourSeconds;
    if (canControl && s.voteSeconds) $('mouseVoteSeconds').value = s.voteSeconds;
    renderMouseActions(s, previous);
    $('mouseBoard').hidden = !host || waiting || !!s.result || s.stage === 'vote';
    const gone = $('mouseCheeseGone');
    if (host && !gone.src) gone.src = 'output/imagegen/mouse/cheese-gone.webp';
    $('mouseCheese').hidden = !host || !night || !s.cheesePresent;
    gone.hidden = !host || !night || s.cheesePresent !== false;
    if (!host && !waiting) {
      const [cue, detail] = s.result ? ['', ''] : !s.private ? ['รอรอบถัดไป', 'คุณจะได้รับการ์ดเมื่อเริ่มรอบใหม่'] :
        s.stage === 'preview' ? ['จำบทบาทและเวลาตื่น', ''] :
          s.stage === 'sleep' ? ['ทุกคนหลับตาครับ', ''] :
            night ? ['ตี' + s.hour, 'ฟังประกาศจากจอกลาง'] :
              s.stage === 'morning' ? ['เช้าแล้ว', 'เปิดดูการ์ดของคุณ'] :
                s.stage === 'vote' ? ['โหวตจับหนูขโมย', s.private.canVote ? 'เลือกผู้ต้องสงสัย 1 คน' : 'ลงคะแนนแล้ว'] : ['', ''];
      $('roomStatus').hidden = !cue;
      $('roomStatus').replaceChildren(cue);
      if (detail) {
        const sub = document.createElement('small');
        sub.textContent = detail;
        $('roomStatus').append(sub);
      }
    }
    if (s.result || s.stage === 'vote') return;
    if (!host || waiting) {

      $('mouseTest').hidden = !host;
      $('mouseTest').textContent = 'ทดสอบเสียงภาษาไทย';
      return;
    }
    $('mouseTest').hidden = true;
    $('mouseTime').hidden = !night;
    $('mouseDetail').textContent = s.stage === 'preview' ? 'เวลาตื่นช่วงละ ' + s.hourSeconds + ' วินาที' :
      s.stage === 'morning' ? 'ลืมตา ดูการ์ดของตัวเอง แล้วเริ่มเกม' : '';

    if (s.stage === 'preview') {
      mouseVoice.pause();
      $('mouseCue').textContent = 'ดูการ์ดบนมือถือ';
      return;
    }
    $('mouseCue').textContent = s.stage === 'sleep' ? 'ทุกคนหลับตาครับ' : night ? 'ตี' + ['หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก'][s.hour - 1] : 'เช้าแล้ว';

    if (previous?.mode !== 'mouse' || previous.roundId !== s.roundId || previous.stage !== s.stage || previous.hour !== s.hour) {
      mouseVoice.src = 'audio/mouse/' + (night ? 'hour-' + s.hour : s.stage === 'sleep' ? 'sleep' : 'morning') + '.m4a';
      closingCuePending = night;
      if (!night || clockEnd - performance.now() > 7000) playMouseCue();
      else closingCuePending = false;
    }
    updateClock();
  }
  function initGolfSettings() {
    if (!games.golf || !$('golfCourse')?.options || $('golfCourse').options.length) return;
    for (const c of games.golf.courses) $('golfCourse').add(new Option(c.name, c.id));
    for (const h of games.golf.holes) $('golfHole').add(new Option('#' + h.number + ' ' + h.name + ' (พาร์ ' + h.par + ')', h.id));
    for (const w of games.golf.windModes) $('golfWind').add(new Option(w.name, w.id));
    for (const o of games.golf.turnOrders) $('golfOrder').add(new Option(o.name, o.id));
  }
  initGolfSettings();
  function sendGolfSettings() {
    $('golfHoleRow').hidden = $('golfCourse').value !== 'single';
    if (state?.display && state.mode === 'golf') {
      pushSettings({
        courseId: $('golfCourse').value,
        holeId: $('golfHole').value,
        windMode: $('golfWind').value,
        turnOrder: $('golfOrder').value
      });
    }
  }
  for (const id of ['golfCourse', 'golfHole', 'golfWind', 'golfOrder']) $(id).onchange = sendGolfSettings;
  function renderGolf(s) {
    const host = s.you === -1, waiting = s.phase === 'waiting', playing = s.phase !== 'waiting';
    $('table').className = waiting ? (host ? 'bigScreen lobbyWaiting' : 'lobbyWaiting') : (host ? 'bigScreen started golfPlaying' : 'golfPlaying');
    $('roomRules').hidden = false;
    if ($('golfScoreOpen')) $('golfScoreOpen').hidden = waiting;
    if ($('golfSoundToggle')) {
      $('golfSoundToggle').hidden = false;
      $('golfSoundToggle').textContent = window.GolfApp?.isSoundEnabled?.() === false ? 'เปิดเสียง' : 'ปิดเสียง';
    }
    $('logOpen').hidden = true;
    $('resetRoom').hidden = !host || waiting;
    $('depart').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    for (const id of ['stageLive', 'mine', 'take', 'ucBoard', 'spyBoard', 'mousePhone', 'mouseBoard', 'mouseDecision', 'mouseSettings', 'mouseTest', 'dmLobby', 'dmResult']) $(id).hidden = true;
    $('golfSettings').hidden = !host || playing;
    $('golfHoleRow').hidden = $('golfCourse').value !== 'single';
    $('begin').hidden = !host || playing;
    $('begin').disabled = s.players.length < games.golf.minPlayers;
    $('begin').textContent = 'เริ่มเกมกอล์ฟ';
    $('members').hidden = playing;
    $('roomStatus').hidden = playing;
    $('codeLabel').hidden = playing;
    $('roomCode').hidden = playing;
    $('roomTitle').hidden = playing;
    $('members').textContent = s.players.map(p => p.name + (p.id === s.you ? ' (คุณ)' : '')).join('　·　');
    $('roomStatus').textContent = s.players.length < 1 ? 'สแกน QR เพื่อเข้าห้อง (เล่นได้ตั้งแต่ 1 คนขึ้นไป)' :
      (host ? 'พร้อมออกรอบแล้ว · ' : 'รอจอกลางเริ่มเกม · ') + s.players.length + ' คน';
    const showQR = host;
    if (showQR && $('invite').hidden) { $('invite').hidden = false; showInvite(s.code); }
    $('invite').hidden = !showQR;
    GolfApp.syncOnline(s, send);
  }
  function restoreRemoteNodes() {
    if ($('dmSettings').parentNode !== $('dmPanel')) $('dmPanel').append($('dmSettings'));
    const packWrap = $('roomPacks').parentElement;
    if (packWrap.parentNode !== $('table')) $('table').insertBefore(packWrap, $('begin'));
    if ($('spyControls').parentNode !== $('spyBoard')) $('spyBoard').insertBefore($('spyControls'), $('spyPhone'));
    if ($('ucDuration').parentNode !== $('ucBoard')) $('ucBoard').insertBefore($('ucDuration'), $('ucActions'));
    if ($('ucOption').parentNode !== $('ucBoard')) $('ucBoard').insertBefore($('ucOption'), $('ucActions'));
    if ($('mouseSettings').parentNode !== $('table')) $('table').insertBefore($('mouseSettings'), $('mouseTest'));
    if ($('golfSettings').parentNode !== $('table')) $('table').insertBefore($('golfSettings'), $('golfBoard'));
    if ($('switchGame').parentNode !== $('toolMenu')) $('toolItems').before($('switchGame'));
  }
  const dmImage = id => 'output/imagegen/dm/roles/' + id + '.webp';
  function closeDmMessage() {
    $('dmMessage').hidden = true;
    $('dmMessage').replaceChildren();
  }
  function evidencePicker(panel, s) {
    const { truth, limit, realCards = [], pool = s.evidence } = s.private;
    const selected = new Set();
    const grid = document.createElement('div');
    grid.className = 'dmChoices';
    const submit = actionButton('', () => {
      if (selected.size !== limit) return;
      send(truth ? 'dmDecoys' : 'dmClue', false, { cardIds: [...selected], version: state.version });
    });
    submit.className = 'main';
    function update() {
      submit.textContent = (truth ? 'ยืนยันภาพลวง' : 'ยืนยันภาพจริง') + ' · ' + selected.size + '/' + limit;
      submit.disabled = selected.size !== limit;
    }
    for (const card of [...pool, ...realCards.filter(c => !pool.some(item => item.id === c.id))]) {
      const button = actionButton('', () => {
        if (selected.has(card.id)) selected.delete(card.id);
        else {
          if (limit === 1) selected.clear();
          if (selected.size === limit) return;
          selected.add(card.id);
        }
        for (const item of grid.children) {
          item.setAttribute('aria-pressed', String(selected.has(item.dataset.id)));
        }
        update();
      });
      button.dataset.id = card.id;
      button.setAttribute('aria-pressed', 'false');
      button.disabled = realCards.some(item => item.id === card.id);
      const image = new Image();
      image.src = card.src;
      image.alt = '';
      button.append(image, button.disabled ? 'จริง · ' + card.name : card.name);
      grid.append(button);
    }
    update();
    panel.append(grid, submit);
  }
  $('dmLead').onchange = () => send('dmLeader', false, { targetId: Number($('dmLead').value) });
  $('dmInvestigate').onclick = () => send('dmInvestigate');
  function showDmAction(s) {
    const personal = s.private;
    if (!personal || !s.evidence) return;
    const panel = $('dmMessage');
    panel.replaceChildren();
    panel.hidden = false;
    function act(label, action, fields = {}) {
      panel.append(actionButton(label, () => {
        send(action, false, { ...fields, version: s.version });
      }));
    }
    function showCards(cards, selectable = false) {
      const grid = document.createElement('div');
      grid.className = 'dmChoices';
      for (const card of cards) {
        const tile = selectable ? actionButton('', () => {
          send('dmExamine', false, { cardId: card.id, version: s.version });
        }) : document.createElement('div');
        const img = new Image();
        img.src = card.src;
        img.alt = '';
        tile.append(img, card.name);
        grid.append(tile);
      }
      panel.append(grid);
    }
    if (personal.options) {
      const guard = personal.role === 'jarvis';
      panel.textContent = guard ? 'จาวิส · เลือกคนที่จะคุ้มครองคืนนี้' : 'เนื้อคู่ · เลือกคู่หนึ่งคนตลอดเกม';
      for (const p of s.players.filter(p => personal.options.includes(p.id))) act(p.name, 'dmPrepare', { targetId: p.id });
      if (guard) act('ไม่คุ้มครองคืนนี้', 'dmPrepare', { targetId: null });
    } else if (personal.inspect) {
      panel.textContent = 'หลักฐานจริง · ดูคนเดียวแล้วกดยืนยัน';
      showCards(personal.inspect);
      act('ดูแล้ว', 'dmInspect');
    } else if (personal.previous) {
      panel.textContent = 'นักนิติวิทยาศาสตร์ · เลือกภาพจากรอบก่อนให้ผู้เสียชีวิตยืนยัน';
      showCards(personal.previous, true);
      act('ข้ามการตรวจ', 'dmExamine', { cardId: null });
    } else if (personal.exam) {
      panel.textContent = 'ยืนยันภาพจากคืนที่คุณเสียชีวิต';
      showCards([personal.exam.card]);
      act(personal.exam.real ? 'ยืนยันว่าเป็นภาพจริง' : 'ยืนยันว่าเป็นภาพลวง', 'dmExamine');
    } else if (personal.targets) {
      panel.textContent = 'เลือกเหยื่อ 1 คน · ยืนยันแล้วเปลี่ยนไม่ได้';
      for (const player of s.players.filter(p => personal.targets.includes(p.id))) {
        act(player.name, 'dmVictim', { targetId: player.id, attackStage: s.stage, nightNumber: s.nightNumber });
      }
    } else if (personal.attackerId) {
      panel.textContent = 'คุณถูกฆ่าโดย ' + s.players.find(p => p.id === personal.attackerId).name + ' · เลือกภาพจริง ' + personal.limit + ' ใบเพื่อชี้ตัวผู้ลงมือ';
      evidencePicker(panel, s);
    } else if (personal.truth) {
      panel.textContent = 'ผู้ลงมือ · เลือกภาพลวง ' + personal.limit + ' ใบ ห้ามเลือกภาพจริง';
      evidencePicker(panel, s);
    } else panel.textContent = personal.voted ? 'เลือกแล้ว · รอผู้ลงมือคนอื่น' : 'รอคำสั่งถัดไป';
  }
  let dmPeekedRound = 0;
  function hideDmCard() {
    closeDmMessage();
    $('dmNumber').hidden = true;
    $('dmFace').src = dmImage('back');
    $('dmCaption').textContent = 'แตะดูบทบาทและหมายเลขของคุณ';
    $('dmPeek').setAttribute('aria-pressed', 'false');
  }
  $('dmPeek').onclick = () => {
    if (state?.mode !== 'dm' || !state.private) return;
    if ($('dmPeek').getAttribute('aria-pressed') === 'true') return hideDmCard();
    closeDmMessage();
    const { role, number } = state.private;
    $('dmNumber').textContent = number ?? '';
    $('dmNumber').hidden = !number;
    dmPeekedRound = state.roundId;
    if (state.stage === 'preview' && state.private.canReady) {
      $('dmReady').hidden = false;
      $('dmReady').disabled = false;
      $('dmReady').textContent = 'พร้อม';
    }
    $('dmFace').src = dmImage(role);
    $('dmCaption').textContent = (number ? 'หมายเลข ' + number + ' · ' : '') + (games.dm.roles[role] ?? 'สามัญชน') + ' · ' +
      (games.dm.killers[role] ? 'ฝ่ายฆาตกร' : 'ฝ่ายประชาชน') + ' · แตะเพื่อปิด';
    $('dmCaption').textContent += ' · ' + games.dm.abilities[role];
    if (state.private.partnerId) $('dmCaption').textContent += ' · คู่ของคุณคือ ' + state.players.find(p => p.id === state.private.partnerId).name;
    $('dmPeek').setAttribute('aria-pressed', 'true');
  };
  $('dmSleepStart').onclick = () => send('startNight');
  $('dmReady').onclick = () => send('dmReady');
  addEventListener('blur', () => { if (state?.mode === 'dm' && state.stage === 'preview') hideDmCard() });
  $('dmStart').onclick = () => send('start');
  function dmVoteLabel(s) {
    if (s.stage === 'discussionEnd') return 'เปิดโหวตครั้งที่ 1';
    if (s.stage === 'defense') return 'แก้ตัวจบแล้ว · เปิดโหวตครั้งที่ 2';
  }
  function renderDmBallot(s, previous) {
    const panel = $('dmBallot'), title = $('dmVoteHeading'), status = $('dmVoteStatus'), choices = $('dmVoteChoices');
    const name = id => s.players.find(p => p.id === id)?.name;
    const label = dmVoteLabel(s);
    panel.hidden = !(label || s.ballot || s.verdict);
    if (panel.hidden) { choices.replaceChildren(); return }
    if (s.ballot) {
      const b = s.ballot;
      title.textContent = 'โหวตครั้งที่ ' + b.number + (b.number === 2 ? ' · ผู้ถูกกล่าวหา ' + name(s.accusedId) : '');
      status.textContent = 'ลงเสียงแล้ว ' + b.received + '/' + b.total + ' คน · ต้องได้ ' + b.required + ' เสียง';
      if (!s.private?.canVote) {
        choices.replaceChildren();
        if (s.players.some(p => p.id === s.you && p.active)) status.textContent += ' · คุณโหวตแล้ว';
        return;
      }
      // Keep focus and scroll position as votes arrive from other devices.
      if (previous?.voteId === s.voteId && choices.childElementCount) return;
      choices.replaceChildren();
      function option(id, text) {
        const btn = actionButton(text, () => {
          if (!confirm(id === null ? 'ยืนยันงดออกเสียง?' : 'ยืนยันโหวต ' + text + '?')) return;
          send('dmVote', false, { voteId: s.voteId, version: s.version, targetId: id });
        });
        choices.append(btn);
      }
      for (const p of s.players) if (p.active && p.id !== s.you) option(p.id, p.name);
      option(null, 'งดออกเสียง');
      return;
    }
    choices.replaceChildren();
    if (s.verdict) {
      const v = s.verdict;
      if (v.reason === 'empty') {
        title.textContent = 'ไม่มีผู้เล่นเหลืออยู่';
        status.textContent = '';
        return;
      }
      title.textContent = v.removedId ? name(v.removedId) + ' ออกจากเกม' : 'ไม่มีใครออกจากเกม';
      const reason = {
        tie: 'คะแนนสูงสุดเสมอกัน', minority: 'ไม่มีใครได้เสียงเกินครึ่ง',
        changed: 'เสียงข้างมากเปลี่ยนไปเลือกคนอื่น', removed: 'บทบาท · ' + (games.dm.roles[v.role] ?? 'สามัญชน')
      };
      if (v.removedIds?.length > 1) title.textContent += ' · ' + name(v.removedIds[1]) + ' ออกตามเนื้อคู่';
      status.textContent = reason[v.reason] + ' · ครั้งที่ ' + v.number + ' ได้สูงสุด ' + v.high + ' เสียง จากเกณฑ์ ' + v.required + ' เสียง';
      return;
    }
    title.textContent = s.accusedId ? 'ให้ ' + name(s.accusedId) + ' แก้ตัว' : 'พร้อมโหวตผู้ต้องสงสัย';
    status.textContent = s.accusedId ? 'ฟังคำแก้ตัวก่อนโหวตอีกครั้ง ต้องเป็นคนเดิมที่ได้เกินครึ่งจึงจะออก' : 'ผู้เล่นที่ยังอยู่เลือกได้คนละ 1 เสียง';
    if (!s.isController && (s.you === -1 || s.leaderId === s.you)) {
      const button = actionButton(label, () => send('dmOpenVote'));
      button.classList.add('main');
      choices.append(button);
    }
  }
  function showDmHistory(history) {
    $('dmReveal').hidden = history;
    $('dmHistory').hidden = !history;
    $('dmShowRoles').setAttribute('aria-pressed', String(!history));
    $('dmShowHistory').setAttribute('aria-pressed', String(history));
  }
  $('dmShowRoles').onclick = () => showDmHistory(false);
  $('dmShowHistory').onclick = () => showDmHistory(true);
  function renderDmResult(s) {
    showDmHistory(false);
    $('dmReveal').scrollTop = $('dmHistory').scrollTop = 0;
    const { winner, reason, roster, history, red, blue } = s.result;
    const name = id => roster.find(p => p.id === id).name;
    const reasons = {
      explosion: 'ระเบิดทำให้ไม่มีผู้รอดชีวิต',
      noKillers: 'ไม่เหลือฆาตกรที่ลงมือได้',
      noCitizens: 'ไม่เหลือฝ่ายประชาชน',
      parity: 'ฝ่ายฆาตกรมีจำนวนเท่ากับหรือมากกว่าฝ่ายประชาชน'
    };
    $('dmWinner').textContent = winner === 'citizens' ? 'ฝ่ายประชาชนชนะ' : 'ฝ่ายฆาตกรชนะ';
    $('dmReason').textContent = reasons[reason];
    $('dmNights').textContent = 'จบเกม · ' + history.length + ' คืน';
    $('dmResult').dataset.winner = winner;
    $('dmSurvivors').textContent = 'เหลือประชาชน ' + blue + ' คน · ฝ่ายฆาตกร ' + red + ' คน';
    const roles = $('dmReveal');
    roles.replaceChildren();
    for (const p of roster) {
      const row = document.createElement('li'), pic = new Image(), label = document.createElement('span');
      pic.src = dmImage(p.role);
      pic.alt = '';
      const player = document.createElement('strong');
      row.classList.toggle('dmRed', !!games.dm.killers[p.role]);
      row.classList.toggle('dmSelf', p.id === s.you);
      player.textContent = p.name + (p.id === s.you ? ' (คุณ)' : '');
      label.append(player, document.createElement('br'), games.dm.roles[p.role] ?? 'สามัญชน');
      const team = document.createElement('small');
      team.textContent = (games.dm.killers[p.role] ? 'ฝ่ายฆาตกร' : 'ประชาชน') + (p.alive ? ' · รอด' : ' · ออก');
      label.append(document.createElement('br'), team);
      row.append(pic, label);
      roles.append(row);
    }
    const log = $('dmHistory');
    log.replaceChildren();
    history.forEach((night, index) => {
      const item = document.createElement('details'), title = document.createElement('summary');
      title.textContent = 'คืนที่ ' + (index + 1) + ' · ' + (night.lost.length ? 'เสียชีวิต ' + night.lost.length + ' คน' : 'ไม่มีผู้เสียชีวิต');
      item.append(title);
      function line(text) {
        const p = document.createElement('p');
        p.textContent = text;
        item.append(p);
      }
      for (const hit of night.hits) line(name(hit.attacker) + ' ลงมือกับ ' + name(hit.victim));
      if (night.lost.length) line('เสียชีวิต · ' + night.lost.map(name).join(' · '));
      if (night.removed.length) line('ออกหลังโหวต · ' + night.removed.map(name).join(' · '));
      const real = night.hits.flatMap(h => h.clues);
      const grid = document.createElement('div');
      grid.className = 'dmEvidenceLog';
      for (const id of new Set([...night.cards, ...real])) {
        const cell = document.createElement('span'), pic = new Image();
        pic.loading = 'lazy';
        pic.src = 'output/imagegen/dm/evidence/' + id + '.webp';
        pic.alt = id;
        cell.append(pic, real.includes(id) ? 'จริง' : night.decoys.includes(id) ? 'ลวง' : '—');
        grid.append(cell);
      }
      item.append(grid);
      log.append(item);
    });
  }
  $('dmReturn').onclick = () => send('reset');
  function renderDm(s, previous) {
    const screen = s.you === -1, n = s.players.length, game = games.dm;
    const playing = s.phase === 'playing';
    if (previous?.mode !== 'dm' || previous.code !== s.code || !playing) dmPeekedRound = 0;
    const table = $('table');
    table.className = 'dmTable' + (s.result ? ' dmFinished' : playing ? ' dmPlaying' : ' lobbyWaiting') + (screen ? ' bigScreen' : ' dmPhone');
    table.classList.toggle('dmPreview', s.stage === 'preview');
    table.classList.toggle('dmSleep', s.stage === 'sleep');
    for (const id of ['stageLive', 'mine', 'take', 'begin', 'resetRoom', 'logOpen']) $(id).hidden = true;
    for (const id of ['roomRules', 'members', 'roomStatus', 'dmLobby']) $(id).hidden = false;
    $('depart').textContent = screen ? 'ปิดห้อง' : 'ออกจากห้อง';
    const showQr = screen && !s.result && (!playing || s.stage === 'preview');
    table.classList.toggle('started', screen && playing && s.stage === 'preview');
    if (showQr && $('invite').hidden) showInvite(s.code);
    $('invite').hidden = !showQr;
    $('members').textContent = s.players.map(p => p.name + (p.id === s.you ? ' (คุณ)' : '')).join('  ·  ');
    $('roomStatus').textContent = 'ผู้เล่นในห้อง ' + n + ' / 30 คน' + (n < 4 ? ' · รออีก ' + (4 - n) + ' คน' : '');
    const night = !!s.evidence;
    const killers = s.private?.killers;
    $('dmKillers').hidden = !killers?.length;
    $('dmKillers').textContent = killers?.length
      ? 'ฆาตกรในทีมคุณ · ' + killers.map(k => 'หมายเลข ' + k.number + ' ' + s.players.find(p => p.id === k.id).name).join(' · ')
      : '';
    $('dmResult').hidden = !s.result;
    if (s.result) {
      hideDmCard();
      $('members').hidden = $('dmLobby').hidden = true;
      $('dmReturn').hidden = !s.settings;
      $('table').classList.add('dmDiscussion');
      if (previous?.phase !== 'finished' && $('remoteMenu').open) $('remoteMenu').close();
      if (!previous?.result || previous.mode !== 'dm' || previous.code !== s.code || previous.roundId !== s.roundId) renderDmResult(s);
      return;
    }
    const attacking = ['night','secondAttack'].includes(s.stage);
    $('dmKillClock').hidden = !attacking || !(screen || s.private?.targets);
    if (!$('dmKillClock').hidden) $('dmKillClock').textContent = clockText();
    $('dmReports').hidden = s.stage !== 'discussion' || !s.reports?.length;
    $('dmReports').textContent = s.reports?.map(r => 'ผลตรวจ · ' + r.card.name + ' เป็นภาพ' + (r.real ? 'จริง' : 'ลวง')).join(' · ') ?? '';
    const discussion = s.stage === 'discussion';
    const skip = s.skipVote, skipButton = $('dmSkipDiscussion'), skipStatus = $('dmSkipStatus');
    skipButton.hidden = !skip || s.private?.canSkip === undefined;
    skipStatus.hidden = !skip || !screen;
    if (skip) {
      const count = skip.received + '/' + skip.required + ' เสียง';
      skipStatus.textContent = 'โหวตข้ามอภิปราย · ' + count;
      skipButton.disabled = !s.private?.canSkip;
      skipButton.textContent = (skipButton.disabled ? 'โหวตข้ามแล้ว' : 'โหวตข้ามอภิปราย') + ' · ' + count;
      skipButton.onclick = () => send('dmSkipDiscussion', false, {voteId:skip.id, version:s.version});
    }
    renderDmBallot(s, previous);
    const showSleepClock = s.stage === 'sleep';
    $('dmClock').hidden = !['sleep', 'discussion', 'discussionEnd'].includes(s.stage);
    $('dmInvestigate').hidden = true;
    $('dmDiscussion').hidden = !discussion && !showSleepClock;
    $('table').classList.toggle('dmDiscussion', discussion);
    if (showSleepClock) {
      $('dmClock').textContent = s.deadline ? clockText() : '00:00';
      $('dmVictimName').textContent = 'ทุกคนหลับตา · กำลังเริ่มกลางคืน';
    } else if (discussion) {
      $('dmClock').textContent = s.deadline ? clockText() : '00:00';
      const victims = $('dmVictimName');
      victims.textContent = s.lostIds.length ? 'ผู้เสียชีวิต' : 'คืนนี้ไม่มีผู้เสียชีวิต';
      for (const id of s.lostIds) {
        const name = document.createElement('mark');
        const nickname = s.players.find(p => p.id === id).name;
        name.textContent = /^\d+$/.test(nickname) ? 'ชื่อ ' + nickname : nickname;
        victims.append(name);
      }
    }
    $('dmGrid').hidden = !discussion || !s.evidence?.length;
    if (!s.private || (s.stage !== 'preview' && s.version !== previous?.version) || s.private.ready !== previous?.private?.ready || s.stage !== previous?.stage || s.roundId !== previous?.roundId || previous?.mode !== 'dm') hideDmCard();
    if (discussion) {
      $('dmGrid').replaceChildren(...s.evidence.map(card => {
        const tile = document.createElement('figure'), img = new Image(), label = document.createElement('figcaption');
        img.src = card.src;
        img.alt = card.id;
        label.textContent = card.name;
        tile.append(img, label);
        return tile;
      }));
    }
    $('dmPeek').hidden = !s.private || s.stage !== 'preview';
    if (night && !s.lostIds && !screen && s.private) showDmAction(s);
    else closeDmMessage();
    const preview = s.stage === 'preview';
    const ready = !!s.private?.ready;
    $('dmReady').hidden = !preview || !s.private || (!ready && dmPeekedRound !== s.roundId);
    $('dmReady').disabled = !s.private?.canReady;
    $('dmReady').textContent = ready ? 'พร้อมแล้ว' : 'พร้อม';
    const allReady = preview && s.readyTotal > 0 && s.readyCount === s.readyTotal;
    $('dmSleepStart').hidden = !screen || !preview;
    $('dmSleepStart').disabled = !allReady;
    $('dmSleepStart').textContent = allReady ? 'ทุกคนพร้อม · สั่งหลับตา' : 'พร้อมแล้ว ' + s.readyCount + '/' + s.readyTotal + ' คน';
    $('dmStart').hidden = playing || !s.settings;
    $('dmCue').textContent = '';
    $('dmPanel').hidden = !screen || playing;
    if (playing) {
      if (!screen && !s.private) $('dmCue').textContent = 'รอเกมถัดไป';
      else if (!screen && discussion && !s.players.some(p => p.id === s.you && p.active))
        $('dmCue').textContent = 'ผู้เสียชีวิตงดให้คำใบ้';
      for (const id of ['dmTitle','members','roomStatus']) $(id).hidden = true;
      $('dmCue').hidden = !$('dmCue').textContent;
      $('dmSettings').hidden = true;
      $('resetRoom').hidden = !screen;

      if (previous?.phase === 'waiting' && $('remoteMenu').open) $('remoteMenu').close();
      return;
    }
    $('dmCue').hidden = false;
    $('dmTitle').hidden = screen;
    $('dmSettings').hidden = !s.settings;
    if (!s.settings) return;
    const plan = game.plan(n, s.settings);
    const picker = $('dmMode'), list = $('dmRoles');
    const keep = previous?.mode === 'dm' && previous.phase === 'waiting' && previous.code === s.code && previous.settings &&
      previous.settingsRevision === s.settingsRevision;
    const pending = keep ? draft() : s.settings;
    $('dmKillSeconds').value = pending.killSeconds ?? 10;
    $('dmKillSeconds').onchange = refresh;
    $('dmMinutes').value = pending.discussionMinutes ?? 3;
    picker.value = pending.auto ? 'auto' : 'manual';
    $('dmMinutes').onchange = refresh;
    picker.onchange = edit;
    list.onchange = () => { manual = draft().counts; refresh() };
    let manual = pending.auto ? plan.counts : pending.counts;
    let syncTimer;
    async function syncDraft() {
      if (state !== s || !session) return;
      if (busy) {
        syncTimer = setTimeout(syncDraft, 100);
        return;
      }
      const panel = $('dmSettings');
      panel.inert = true;
      try {
        await send('updateSettings', false, { mode: 'dm', settings: draft() });
      } finally {
        panel.inert = false;
      }
      // Polling replaces s on a successful save or a conflicting room update.
      if (state === s && session) {
        $('dmHint').textContent = 'ยังซิงก์ไม่ได้ กำลังลองใหม่…';
        syncTimer = setTimeout(syncDraft, 2000);
      }
    }
    function edit() {
      const auto = picker.value === 'auto';
      const counts = auto ? game.plan(n, { auto: true }).counts : manual;
      list.replaceChildren();
      let team;
      for (const [id, name] of Object.entries(game.roles)) {
        if (auto && !counts[id]) continue;
        if (team !== !!game.killers[id]) {
          team = !!game.killers[id];
          const title = document.createElement('strong');
          title.textContent = game.killers[id] ? 'ฝ่ายฆาตกร' : 'ฝ่ายประชาชน';
          list.append(title);
        }
        const row = document.createElement('label');
        row.append(document.createTextNode(name));
        if (auto) {
          const amount = document.createElement('span');
          amount.textContent = counts[id] + ' คน';
          row.append(amount);
        } else {
          const select = document.createElement('select');
          select.name = id;
          for (let i = 0; i <= Math.max(n, counts[id] || 0); i++) select.add(new Option(i, i));
          select.value = counts[id] || 0;
          row.append(select);
        }
        list.append(row);
      }
      refresh();
    }
    function draft() {
      const killSeconds = Number($('dmKillSeconds').value);
      const discussionMinutes = Number($('dmMinutes').value);
      if (picker.value === 'auto') return { auto: true, killSeconds, discussionMinutes };
      return { auto: false, killSeconds, discussionMinutes, counts: Object.fromEntries([...list.querySelectorAll('select')].map(el => [el.name, Number(el.value)])) };
    }
    function refresh() {
      const settings = draft(), p = game.plan(n, settings);
      $('dmHint').textContent = settings.auto && n >= 13 ? 'สัดส่วนทดลองสำหรับวงใหญ่' : '';
      $('dmTotal').textContent = p.error || 'สามัญชน ' + p.civilian + ' คน · รวม ' + n + ' คน';
      clearTimeout(syncTimer);
      const dirty = settings.killSeconds !== (s.settings.killSeconds ?? 10) || settings.discussionMinutes !== (s.settings.discussionMinutes ?? 3) || settings.auto !== s.settings.auto || (!settings.auto && Object.keys(game.roles).some(
        id => settings.counts[id] !== (plan.counts[id] ?? 0)));
      if (dirty && (settings.auto || !p.error)) syncTimer = setTimeout(syncDraft, 250);
      $('dmStart').disabled = dirty || !!plan.error;
      $('dmStart').textContent = p.error || (dirty ? 'กำลังปรับตั้งค่า…' : 'เริ่มเกม · แจกบทบาท');
      const remote = $('remoteActions').querySelector('[data-dm-start]');
      if (remote) {
        remote.disabled = $('dmStart').disabled;
        remote.textContent = $('dmStart').textContent;
      }
    }
    edit();
  }
  function renderRemote(s) {
    const open = $('remoteMenu').open;
    const active = !!s?.isController;
    $('remoteOpen').hidden = !active;
    if (!active) {
      if (open) $('remoteMenu').close();
      restoreRemoteNodes();
      $('switchGame').hidden = s?.you !== -1;
      return;
    }
    restoreRemoteNodes();
    const slot = $('remoteSettingsSlot');
    const playing = s.phase === 'playing';
    let hasSettings = false;
    if (s.mode === 'dm' && s.phase === 'waiting') {
      slot.append($('dmSettings'));
      hasSettings = true;
    }
    if (s.mode === 'ranks' && !playing) {
      const wrap = $('roomPacks').parentElement;
      wrap.hidden = false;
      slot.append(wrap);
      hasSettings = true;
    } else if (s.mode === 'spy' && !playing) {
      $('spyControls').hidden = false;
      slot.append($('spyControls'));
      hasSettings = true;
    } else if (s.mode === 'undercover' && !playing) {
      $('ucDuration').hidden = false;
      $('ucOption').hidden = false;
      slot.append($('ucDuration'), $('ucOption'));
      hasSettings = true;
    } else if (s.mode === 'mouse' && s.phase === 'waiting') {
      $('mouseSettings').hidden = false;
      slot.append($('mouseSettings'));
      hasSettings = true;
    } else if (s.mode === 'golf' && s.phase === 'waiting') {
      $('golfSettings').hidden = false;
      $('golfHoleRow').hidden = $('golfCourse').value !== 'single';
      slot.append($('golfSettings'));
      hasSettings = true;
    }
    $('remoteSettingsSection').hidden = !hasSettings;
    if (open) {
      $('remoteSwitchSlot').append($('switchGame'));
      $('switchGame').hidden = false;
    } else {
      $('switchGame').hidden = true;
    }
    const count = (s.players ?? s.names).length;
    const phaseLabel = s.phase === 'waiting' ? 'ห้องรอ' : playing ? 'กำลังเล่น' : 'จบรอบแล้ว';
    $('remoteStatus').textContent = games[s.mode].title + ' · ' + phaseLabel + ' · ' + count + ' คน';
    $('remotePlayers').textContent = 'ผู้เล่นในห้อง · ' + count + ' คน';
    $('remoteReset').hidden = s.mode === 'undercover' ? !playing : s.phase === 'waiting';
    const actions = $('remoteActions');
    actions.replaceChildren();
    const addAction = (label, run, disabled = false, primary = true) => {
      const btn = actionButton(label, run);
      btn.disabled = disabled;
      if (primary) btn.classList.add('main');
      actions.append(btn);
    };
    if (s.mode === 'dm') {
      if (s.phase === 'waiting') {
        addAction($('dmStart').textContent, () => send('start'), $('dmStart').disabled);
        actions.lastElementChild.dataset.dmStart = 'true';
      } else if (s.stage === 'preview') {
        addAction('ทุกคนพร้อม · สั่งหลับตา', () => send('startNight'), s.readyCount !== s.readyTotal);
      } else if (s.result) {
        $('remoteReset').hidden = true;
        addAction('กลับห้องรอ', () => {
          $('remoteMenu').close();
          send('reset');
        });
      }
      if (dmVoteLabel(s)) addAction(dmVoteLabel(s), () => {
        $('remoteMenu').close();
        send('dmOpenVote');
      });
      $('remoteActionsSection').hidden = !actions.childElementCount;
      return;
    }
    if (s.mode === 'spy') {
      const activeCount = s.players.filter(p => !playing || p.active).length;
      if (!playing) {
        addAction(activeCount < 3 ? 'ต้องมี 3 คน · รออีก ' + (3 - activeCount) + ' คน' : s.phase === 'finished' ? 'เล่นอีกรอบ' : 'เริ่มเกม',
          () => send('start'), activeCount < 3);
      } else if (s.stage === 'preview') {
        addAction('เริ่มจับเวลา', () => send('spyStartTimer'));
      }
    } else if (s.mode === 'undercover') {
      if (!playing) {
        const game = games.undercover, white = $('ucWhite');
        const need = (white.checked ? game.minPlayersWithWhite : game.minPlayers) - s.players.length;
        addAction(need > 0 ? 'รออีก ' + need + ' คน' : s.result ? 'เล่นอีกรอบ' : 'เริ่มเกม', () => {
          if ($('ucSeconds').reportValidity() && $('ucVoteSeconds').reportValidity()) {
            send('start', false, { withWhite: white.checked, clueSeconds: $('ucSeconds').valueAsNumber, voteSeconds: $('ucVoteSeconds').valueAsNumber });
          }
        }, need > 0);
      } else if (s.stage === 'preview') {
        addAction('เริ่มใบ้คำ', () => send('startClues'));
      } else if (s.stage === 'clue') {
        addAction('ใบ้แล้ว · ส่งต่อ', () => send('clueDone'));
      } else if (s.stage === 'discussion') {
        addAction('เปิดโหวต', () => send('startVote'));
      }
    } else if (s.mode === 'mouse') {
      if (s.phase === 'waiting') {
        const need = games.mouse.minPlayers - s.players.length;
        addAction(need > 0 ? 'ต้องมี ' + games.mouse.minPlayers + ' คน · รออีก ' + need + ' คน' : 'เริ่มเกม', () => send('start'), need > 0);
      } else if (s.stage === 'preview') {
        addAction('ทุกคนพร้อม · สั่งหลับตา', () => send('startNight'));
      } else if (s.stage === 'morning') {
        addAction(s.cheesePresent ? 'เฉลยผล' : 'เปิดโหวตจับหนูขโมย', () => send('startVote'));
      } else if (s.result) {
        addAction('กลับห้องรอ', () => send('reset'));
      }
    } else if (arenaMode(s.mode) || s.mode === 'potion') {
      if (!playing) addAction(arenaStartLabel(s), () => send('start'), s.players.length < 2);
    } else if (s.mode === 'golf') {
      if (s.phase === 'waiting') {
        addAction('เริ่มเกมกอล์ฟ', () => send('start'), s.players.length < games.golf.minPlayers);
      } else if (s.stage === 'holeEnd') {
        addAction('ไปหลุมถัดไป →', () => send('golfNextHole'));
      } else if (s.stage === 'finished') {
        addAction('เล่นอีกรอบ', () => send('start'));
      }
    } else {
      if (!playing) {
        addAction(s.phase === 'waiting' ? 'เริ่มเกม' : 'เล่นอีกรอบ', () => send('start'), s.names.length < 1);
      }
    }
    $('remoteActionsSection').hidden = !actions.childElementCount;
  }
  $('remoteOpen').onclick = () => {
    if (!state?.isController) return;
    cover();
    hideRole();
    hideWord();
    concealMouseCard();
    $('remoteMenu').showModal();
    $('switchGame').open = false;
    renderRemote(state);
    $('remoteMenu').scrollTop = 0;
  };
  $('remoteMenu').onclose = () => {
    if (state?.isController) {
      $('switchGame').hidden = true;
      $('switchGame').open = false;
    }
  };
  $('remotePlayers').onclick = () => {
    $('remoteMenu').close();
    $('playerCount').click();
  };
  $('remoteReset').onclick = () => {
    if (!state?.isController) return;
    const text = state.mode === 'undercover' ? 'ยกเลิกรอบนี้และเก็บคะแนนสะสมไว้?' :
      state.mode === 'spy' ? 'รีเซ็ตเกมและกลับห้องรอโดยเก็บคะแนนสะสมไว้?' :
        'รีเซ็ตเกมและกลับห้องรอ? คะแนน/ไพ่ของรอบนี้จะถูกล้าง';
    if (!confirm(text)) return;
    $('remoteMenu').close();
    send(state.mode === 'spy' ? 'spyCancel' : 'reset');
  };
  function placeDmPreferences(inGame) {
    const parent = $(inGame ? 'toolMenu' : 'dmGuide');
    if ($('dmPreferences').parentNode !== parent) parent.append($('dmPreferences'));
  }
  const arenaMode = mode => mode === 'sumo' || mode === 'rush';
  const liveArena = () => arenaMode(state?.mode) && state.phase === 'playing';
  let pollTimer;
  function arenaStartLabel(s) {
    if (s.phase === 'waiting') return 'เริ่ม ' + games[s.mode].title;
    return s.mode === 'potion' ? 'เริ่มเกมใหม่' : 'เล่นอีกครั้ง';
  }
  function renderArenaRoom(s) {
    const host = s.you === -1, waiting = s.phase === 'waiting', playing = s.phase === 'playing';
    $('table').className = 'sumoTable ' + (host ? 'bigScreen ' : '') + (waiting ? 'lobbyWaiting' : 'sumoActive inRound');
    for (const id of ['stageLive','mine','take','logOpen','spyBoard','mouseBoard','mousePhone','mouseSettings','mouseDecision','mouseTest','golfSettings','dmLobby','dmResult']) $(id).hidden = true;
    for (const id of ['members','roomStatus','codeLabel','roomCode','roomTitle']) $(id).hidden = !waiting;
    $('roomRules').hidden = false;
    $('depart').textContent = host ? 'ปิดห้อง' : 'ออกจากห้อง';
    $('resetRoom').hidden = !host || waiting;
    $('begin').hidden = !host || playing;
    $('begin').disabled = s.players.length < 2;
    $('begin').textContent = arenaStartLabel(s);
    $('members').textContent = s.players.map(p => p.name).join(' · ');
    $('roomStatus').textContent = s.players.length + ' / ' + games[s.mode].maxPlayers + ' คน · ' + (s.players.length < 2 ? 'ต้องมีอย่างน้อย 2 คน' : s.mode==='rush'?'วิ่งไปยืนบนสีที่ประกาศ':'ชนคู่แข่งให้ตกเวที');
    const brewInvite = host && s.mode === 'potion' && playing;
    $('table').classList.toggle('brewInvite', brewInvite);
    const showInvitePanel = (host && waiting) || brewInvite;
    if (showInvitePanel && $('invite').hidden) {
      $('invite').hidden = false;
      showInvite(s.code);
    }
    $('invite').hidden = !showInvitePanel;
    if (s.mode === 'potion') {
      if (s.phase === 'finished' && s.isController) $('begin').hidden = false;
      $('roomStatus').textContent = s.players.length + ' / 20 คน · ' + (s.players.length < 2 ? 'ต้องมีอย่างน้อย 2 คน' : 'เพดานสุ่ม 25–40 · เกินเพดานรับ 1 ช็อต');
      PotionUI.update(s, send, pushSettings);
    } else SumoUI.update(s);
    renderRemote(s);
  }
  function render(s) {
    if (arenaMode(s.mode) && state?.mode === s.mode && state.code === s.code && state.version === s.version && !s.music && !s.presence && state.isController === s.isController) {
      state = s;
      SumoUI.update(s);
      return;
    }
    placeDmPreferences(s.mode === 'dm' && s.phase === 'playing');
    roomMusicUI.sync(s, session);
    dmGuideUI.sync(s);
    if (s.deadline) clockEnd = performance.now() + s.deadline - s.serverNow;
    if (s.presence) presence = s.presence;
    if (s.settingsRevision !== undefined) settingsRevision = s.settingsRevision;
    const controlChanged = Boolean(state?.isController) !== Boolean(s.isController) || state?.controllerName !== s.controllerName;
    const settingsChanged = state?.settingsRevision !== s.settingsRevision;
    if (state?.version === s.version && state.code === s.code && !controlChanged && !settingsChanged) {
      if (s.presence && $('managePlayers').open) listPlayers();
      return;
    }
    const screen = s.you === -1, canControl = screen || !!s.isController;
    const changed = state?.mode !== s.mode;
    if (changed || controlChanged) {
      if (changed) {
        if (state?.mode === 'potion') PotionUI.close();
        if (arenaMode(state?.mode)) SumoUI.close();
        if (state?.mode === 'mouse') clearMouse();
        if (state?.mode === 'golf') {
          window.GolfApp?.clearOnline();
          $('golfSettings').hidden = true;
          if ($('golfScoreOpen')) $('golfScoreOpen').hidden = true;
          if ($('golfSoundToggle')) $('golfSoundToggle').hidden = true;
        }
        $('dmLobby').hidden = true;
        $('dmResult').hidden = true;
        $('ucBoard').hidden = true;
        $('ucScores').hidden = true;
        $('ucScores').open = false;
        $('ucRanking').replaceChildren();
        $('ucWhite').checked = false;
        $('ucSeconds').value = games.undercover.clueSeconds;
        $('ucVoteSeconds').value = games.undercover.voteSeconds;
        $('ucRetry').textContent = '';
        if (state) {
          stopEffect();
          cover();
          for (const id of ['spyMenu', 'roundLog', 'toolMenu', 'remoteMenu']) if ($(id).open) $(id).close();
          $('table').insertBefore($('invite'), $('members'));
          $('table').className = '';
          names.clear();
          for (const id of ['spyMenuOpen', 'spyBoard']) $(id).hidden = true;
          for (const id of ['roomTitle', 'members', 'roomStatus', 'codeLabel', 'roomCode']) $(id).hidden = false;
        }
      }
      $('switchGame').open = false;
      $('gameOptions').replaceChildren();
      if (canControl) {
        for (const target of Object.keys(games)) {
          if (target === s.mode) continue;
          const source = document.querySelector('#home [data-game="' + target + '"]');
          const cover = source.querySelector('.art').cloneNode(true);
          cover.setAttribute('aria-hidden', 'true');
          const button = actionButton('', () => {
            if (confirm('เปลี่ยนเป็น ' + games[target].title + '? รอบเดิมจะสิ้นสุด คะแนนและประวัติจะถูกล้าง ทุกคนยังอยู่ห้องเดิม')) {
              if ($('remoteMenu').open) $('remoteMenu').close();
              send('switchGame', false, { mode: target });
            }
          });
          button.append(cover, source.querySelector('strong').cloneNode(true));
          $('gameOptions').append(button);
        }
      }
      if (!canControl && $('managePlayers').open) $('managePlayers').close();
    }
    $('switchGame').hidden = !screen;
    if (s.hand && (changed || state.hand.length !== s.hand.length)) cover();
    const previous = state;
    state = s;
    $('playerCount').hidden = !screen;
    $('playerCount').textContent = 'ผู้เล่น · ' + (s.players ?? s.names).length + ' คน ›';
    if ($('managePlayers').open) listPlayers();
    $('home').hidden = true;
    $('online').hidden = false;
    $('entry').hidden = true;
    $('table').hidden = false;
    $('roomCode').textContent = s.code;
    updateCopyInvite();
    $('roomTitle').textContent = games[s.mode].title;
    $('table').classList.toggle('rankTable', s.mode === 'ranks' && s.phase === 'playing');
    renderRankHolders(s);
    const showPacks = s.mode === 'ranks' && s.phase !== 'playing' && (s.display ? canControl : s.you === 0);
    $('roomPacks').parentElement.hidden = !showPacks;
    if (showPacks) {
      if (s.settings?.deckCount != null) applyRoomSettings(s);
      else if (!previous || previous.code !== s.code || previous.mode !== s.mode) $('roomPacks').value = $('localPacks').value;
      $('packTip').hidden = s.names.length <= 7;
    }
    if (canControl && s.phase !== 'playing' && s.mode !== 'mouse') applyRoomSettings(s);
    if (arenaMode(s.mode) || s.mode === 'potion') return renderArenaRoom(s);
    if (s.mode === 'dm') { renderDm(s, previous); renderRemote(s); return }
    if (s.mode === 'mouse') { renderMouse(s, previous); renderRemote(s); return }
    if (s.mode === 'undercover') { renderUndercover(s); renderRemote(s); return }
    if (s.mode === 'spy') { renderSpy(s); renderRemote(s); return }
    if (s.mode === 'golf') { renderGolf(s); renderRemote(s); return }
    $('members').textContent = s.names.map((n, i) => n + (i === s.you ? ' (คุณ)' : '') + (i === 0 && !s.display ? ' ♛' : '')).join('　·　');
    const waiting = s.phase === 'waiting', playing = s.phase === 'playing';
    $('table').classList.remove('waitingRoom');
    $('table').classList.toggle('lobbyWaiting', waiting);
    $('table').classList.toggle('started', !waiting);
    const host = s.display ? screen : s.you === 0;
    const showQR = host && (waiting || s.display);
    $('logOpen').hidden = waiting && s.you !== -1;
    const count = s.history?.length ?? s.hand.length;
    $('logOpen').textContent = 'ประวัติไพ่ · ' + count;
    $('logOpen').setAttribute('aria-label', s.you === -1 ? 'ประวัติไพ่ทั้งวง' : 'ประวัติไพ่ของฉัน');
    if ($('roundLog').open) {
      if (waiting || !count) $('roundLog').close();
      else if (count !== (previous?.history?.length ?? previous?.hand.length)) fillLog();
    }
    if (showQR && $('invite').hidden) {
      $('invite').hidden = false;
      showInvite(s.code);
    }
    $('invite').hidden = !showQR;
    $('roomStatus').textContent = waiting ? (host ? 'ส่งรหัสให้เพื่อนเข้าห้อง' : 'รอเจ้าของห้องเริ่มเกม') + ' · ' + s.names.length + ' คน' :
      playing ? (s.turn === s.you ? 'ถึงตาคุณแล้ว' : 'รอ ' + s.names[s.turn] + ' จั่วไพ่') + ' · เหลือ ' + s.leftCount + ' ใบ' : 'จบรอบแล้ว';
    $('begin').hidden = playing || !host;
    $('resetRoom').hidden = !host || s.phase === 'waiting';
    $('begin').disabled = s.names.length < (s.display ? 1 : 2);
    $('begin').textContent = waiting ? 'เริ่มเกม' : 'เล่นอีกรอบ';
    $('take').hidden = !!s.display || !playing || s.turn !== s.you;
    $('mine').hidden = waiting || !!s.display;
    renderDisplay(s, changed ? null : previous);
    $('peek').disabled = !s.hand.length;
    $('personal').textContent = 'ไพ่ของฉัน · ' + s.hand.length + ' ใบ';
    renderRemote(s);
  }
  function fillLog() {
    if (state.mode === 'spy') {
      $('logTitle').textContent = 'ประวัติรอบ';
      const list = $('logCards');
      list.replaceChildren();
      if (!state.history.length) list.textContent = 'ยังไม่มีรอบที่จบแล้ว';
      for (const result of state.history) {
        const row = document.createElement('li');
        row.textContent = 'รอบ ' + result.roundId + ' · ' + resultText(state, result);
        row.append(document.createElement('br'), Object.entries(result.points)
          .map(([id, n]) => (names.get(id) ?? id) + ' +' + n).join(' · '));
        list.prepend(row);
      }
      return;
    }
    const entries = state.history ?? state.hand.map(id => ({ id, name: state.names[state.you] }));
    $('logTitle').textContent = state.you === -1 ? 'ประวัติไพ่ทั้งวง' : 'ประวัติไพ่ของฉัน';
    const list = $('logCards');
    list.replaceChildren();
    if (!entries.length) list.textContent = 'ยังไม่มีไพ่ที่เปิดในรอบนี้';
    entries.forEach(({ id, name }, index) => {
      const card = games[state.mode].cards[id];
      const row = document.createElement('li'), heading = document.createElement('strong');
      row.className = card.y ? 'y' : '';
      heading.textContent = (index + 1) + ' · ' + name + ' — ' + card.n;
      row.append(heading, document.createElement('br'), card.t);
      list.prepend(row);
    });
  }
  $('logOpen').onclick = () => { fillLog(); $('roundLog').showModal() };
  $('roomRules').onclick = () => { if (state) showRules(games[state.mode]) };
  if ($('golfScoreOpen')) $('golfScoreOpen').onclick = () => window.GolfApp?.openScorecard?.();
  if ($('golfSoundToggle')) $('golfSoundToggle').onclick = () => {
    const on = window.GolfApp?.toggleSound?.();
    $('golfSoundToggle').textContent = on === false ? 'เปิดเสียง' : 'ปิดเสียง';
  };
  $('spyStartTimer').onclick = () => send('spyStartTimer');
  $('resetRoom').onclick = () => {
    if (confirm(state?.mode === 'undercover' ? 'ยกเลิกรอบนี้และเก็บคะแนนสะสมไว้?' : 'รีเซ็ตเกมและกลับห้องรอ? คะแนน/ไพ่ของรอบนี้จะถูกล้าง')) send('reset');
  };
  $('spyCancel').onclick = () => {
    if (confirm('รีเซ็ตเกมและกลับห้องรอโดยเก็บคะแนนสะสมไว้?')) {
      $('spyMenu').close();
      send('spyCancel');
    }
  };
  $('roundLog').onclose = () => $('logCards').replaceChildren();
  function exit() {
    if (arenaMode(state?.mode) || state?.mode === 'potion') {
      if (state.mode === 'potion') PotionUI.close();
      else SumoUI.close();
      $('table').className = '';
      for (const id of ['roomTitle','members','roomStatus','codeLabel','roomCode']) $(id).hidden = false;
    }
    placeDmPreferences(false);
    dmGuideUI.sync(null);
    $('switchGame').hidden = true;
    if (state?.mode === 'mouse') {
      clearMouse();
      $('table').className = '';
      $('roomStatus').hidden = $('members').hidden = false;
    }
    if (state?.mode === 'golf') {
      window.GolfApp?.clearOnline();
      $('golfSettings').hidden = true;
      if ($('golfScoreOpen')) $('golfScoreOpen').hidden = true;
      if ($('golfSoundToggle')) $('golfSoundToggle').hidden = true;
      $('table').className = '';
      for (const id of ['roomTitle', 'members', 'roomStatus', 'codeLabel', 'roomCode']) $(id).hidden = false;
    }
    if (state?.mode === 'undercover') {
      $('table').className = '';
      $('ucBoard').hidden = true;
      $('ucScores').hidden = true;
      $('ucScores').open = false;
      $('ucRanking').replaceChildren();
      $('members').hidden = $('roomStatus').hidden = false;
      $('ucWhite').checked = false;
      $('ucSeconds').value = games.undercover.clueSeconds;
      $('ucVoteSeconds').value = games.undercover.voteSeconds;
    }
    if ($('managePlayers').open) $('managePlayers').close();
    if ($('toolMenu').open) $('toolMenu').close();
    if ($('remoteMenu').open) $('remoteMenu').close();
    restoreRemoteNodes();
    if (state?.mode === 'spy') {
      $('spyMenu').close();
      $('spyMenuOpen').hidden = true;
      $('table').insertBefore($('invite'), $('members'));
      names.clear();
      $('table').className = '';
      $('spyBoard').hidden = true;
      $('spyMinutes').value = '8';
      for (const id of ['members', 'roomStatus', 'codeLabel']) $(id).hidden = false;
    }
    if ($('roundLog').open) $('roundLog').close();
    stopEffect();
    roomMusicUI.clear();
    try {
      if (session && savedPlayer()?.token === session.token) localStorage.removeItem(key);
    } catch { }
    session = state = null;
    settingsRevision = undefined;
    presence = [];
    $('remoteOpen').hidden = true;
    showResume();
    $('invite').hidden = true;
    $('joinCode').value = '';
    try { sessionStorage.removeItem(key) } catch { }
    cover();
    $('online').hidden = true;
    $('entry').hidden = false;
    $('table').hidden = true;
    $('home').hidden = false;
    message.textContent = '';
  }
  async function send(action, display = false, fields = {}) {
    if ((action === 'create' && display && mode === 'dm') || (state?.mode === 'dm' && state.you === -1 && ['start', 'startNight'].includes(action))) dmGuideUI.unlock();
    if (action === 'start' || (action === 'create' && display && mode === 'sumo')) ambience.unlock();
    if (action !== 'state' && action !== 'sumoMove') $('ucRetry').textContent = $('spyRetry').textContent = '';
    if (busy) {
      const mouseReset = action === 'reset' && state?.mode === 'mouse';
      if ((busy === 'state' || busy === 'sumoMove' || mouseReset) && action !== 'state' && (!queued || mouseReset)) {
        const ballot = ['brew', 'vote', 'spyVote', 'spyFinalVote'].includes(action);
        // Keep the original vote identity even if polling advances the round.
        if (ballot) fields = { ...fields, version: state.version, roundId: state.roundId, voteId: state.voteId };
        queued = { action, version: state?.version, display, fields, ballot: ballot || action === 'dmSkipDiscussion', code: state?.code, mode: state?.mode, mouseReset, roundId: state?.roundId };
      } else if (action === 'golfShoot') {
        window.GolfApp?.abortOnlineShot?.();
      }
      return;
    }
    if (location.protocol === 'file:') {
      message.textContent = 'บน Mac ให้ดับเบิลคลิก Start-Cradzaza.command ในโฟลเดอร์เกม แล้วเล่นผ่านหน้าเว็บที่เปิดขึ้น';
      return;
    }
    busy = action;
    const started = performance.now();
    let succeeded = false;
    try {
      const payload = session ? { ...session, musicRevision: roomMusicUI.revision, settingsRevision, version: state?.version } : { mode, display, name: $('nickname').value, code: $('joinCode').value.trim().toUpperCase() };
      if (action === 'start' && state?.mode === 'ranks') payload.deckCount = Number($('roomPacks').value);
      if (action === 'state' && state) payload.since = state.version;
      if (!state || (state.you === -1 && (!arenaMode(state.mode) || state.phase !== 'playing' || $('managePlayers').open)) || (state.isController && $('managePlayers').open)) payload.presence = true;
      if (state?.mode === 'mouse') {
        payload.roundId = state.roundId;
        if (action === 'start') {
          payload.hourSeconds = Number($('mouseSeconds').value);
          payload.voteSeconds = Number($('mouseVoteSeconds').value);
          payload.guardCount = Number($('mouseGuards').value);
          payload.readerCount = Number($('mouseReaders').value);
          payload.accompliceLimit = Number($('mouseAccomplices').value);
          payload.sleepyCount = Number($('mouseSleepers').value);
        }
      }
      if (state?.mode === 'undercover') Object.assign(payload, { roundId: state.roundId, voteId: state.voteId });
      if (state?.mode === 'spy') {
        payload.roundId = state.roundId;
        if (action === 'start') {
          payload.durationMinutes = Number($('spyMinutes').value);
          payload.voteMinutes = Number($('spyVoteMinutes').value);
        }
      }
      if (state?.mode === 'golf') {
        payload.roundId = state.roundId;
        if (action === 'start') {
          payload.courseId = $('golfCourse').value;
          payload.holeId = $('golfHole').value;
          payload.windMode = $('golfWind').value;
          payload.turnOrder = $('golfOrder').value;
        }
      }
      const post = body => fetch('/api/room', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
      });
      let response = await post({ ...payload, ...fields, action });
      // The clock or a vote can advance while the host confirms. Never reset a new round.
      if (response.status === 409 && action === 'reset' && state?.mode === 'mouse') {
        response = await post({ ...session, action: 'state', presence: true });
        if (response.ok) {
          const fresh = await response.clone().json();
          if (fresh.mode === 'mouse' && fresh.roundId === payload.roundId && fresh.phase !== 'waiting')
            response = await post({ ...payload, version: fresh.version, action });
        }
      }
      const result = await response.json();
      if (!response.ok) {
        if (action === 'sumoMove') { queued = {action:'state',version:state.version}; return }
        if (action === 'golfShoot') window.GolfApp?.abortOnlineShot?.();
        if (response.status === 403 && ['state', 'leave'].includes(action)) {
          exit(); alert(result.error); return;
        }
        if (response.status === 409 && (state?.mode === 'mouse' || state?.mode === 'golf')) {
          queued = { action: 'state', version: state.version };
        }
        if (response.status === 409 && state?.mode === 'undercover') {
          $('ucRetry').textContent = 'สถานะเปลี่ยน กรุณาตรวจแล้วส่งใหม่';
          queued = { action: 'state', version: state.version };
        }
        if (response.status === 409 && state?.mode === 'spy') {
          $('spyRetry').textContent = 'สถานะห้องเปลี่ยน คำสั่งยังไม่สำเร็จ กรุณาตรวจคิวแล้วลองใหม่';
          queued = { action: 'state', version: state.version };
        }
        message.textContent = result.error;
        return;
      }
      succeeded = true;
      if (result.unchanged) {
        if (result.serverNow && state.deadline) clockEnd = performance.now() + state.deadline - result.serverNow;
        if (result.presence && result.presence.some((v, i) => v !== presence[i])) {
          presence = result.presence;
          if ($('managePlayers').open) listPlayers();
        }
        message.textContent = '';
        return;
      }
      if (result.left) { exit(); return }
      if (result.token) {
        session = { code: result.code, token: result.token };
        try { sessionStorage.setItem(key, JSON.stringify(session)) } catch { }
        if (result.you !== -1) try { localStorage.setItem(key, JSON.stringify(session)) } catch { }
      }
      message.textContent = '';
      render(result);
    } catch {
      if (action === 'golfShoot') window.GolfApp?.abortOnlineShot?.();
      message.textContent = session ? 'เชื่อมต่อไม่ได้ กำลังลองใหม่…' : 'เชื่อมต่อไม่ได้ ตรวจสอบว่าเว็บเปิดผ่าน server.mjs';
    } finally {
      busy = false;
      // Count network time toward the frame interval. Never overlap room requests.
      if (liveArena()) schedulePoll(succeeded ? Math.max(0, 40 - (performance.now() - started)) : 250);
      const pending = queued;
      queued = null;
      const sameGameVote = pending?.ballot && pending.code === state?.code && pending.mode === state?.mode;
      const sameMouseRound = pending?.mouseReset && pending.code === state?.code && state.mode === 'mouse' &&
        pending.roundId === state.roundId && state.phase !== 'waiting';
      if (pending && session && (pending.mouseReset ? sameMouseRound : pending.version === state?.version || sameGameVote))
        send(pending.action, pending.display, pending.fields);
      else if (pending?.action === 'golfShoot') window.GolfApp?.abortOnlineShot?.();
      else if (pending && state?.mode === 'undercover') $('ucRetry').textContent = 'สถานะเปลี่ยน กรุณาตรวจแล้วส่งใหม่';
      else if (pending && state?.mode === 'spy' && state.private)
        $('spyRetry').textContent = 'สถานะห้องเปลี่ยน คำสั่งยังไม่สำเร็จ กรุณาตรวจคิวแล้วลองใหม่';
    }
  }
  $('screenHost').onclick = () => {
    if (busy) return;
    showOnline();
    $('entry').hidden = true;
    message.textContent = 'กำลังสร้างห้อง…';
    send('create', true);
  };
  $('liveCard').onclick = () => send('draw');
  $('pass').onclick = () => send('next');
  function showOnline() {
    $('home').hidden = true;
    $('online').hidden = false;
  }
  $('backHome').onclick = () => { if (!busy) exit() };
  function openEntry(code = '') {
    showOnline();
    $('entry').hidden = false;
    $('joinCode').value = code;
    message.textContent = '';
    $(code ? 'nickname' : 'joinCode').focus();
  }
  $('joinByCode').onclick = () => openEntry();
  $('entry').onsubmit = e => {
    e.preventDefault();
    const code = $('joinCode').value.trim().toUpperCase();
    if (!/^[A-F0-9]{8}$/.test(code)) {
      message.textContent = 'กรอกรหัสห้อง 8 ตัว ใช้ตัวเลข 0–9 และตัวอักษร A–F';
      $('joinCode').focus();
      return;
    }
    if (!$('nickname').value.trim()) {
      message.textContent = 'กรุณากรอกชื่อของคุณ';
      $('nickname').focus();
      return;
    }
    $('joinCode').value = code;
    send('join');
  };
  $('roomPacks').onchange = () => {
    if (state?.display && state.mode === 'ranks') pushSettings({ deckCount: Number($('roomPacks').value) });
  };
  $('spyMinutes').onchange = () => {
    const v = Number($('spyMinutes').value);
    if (Number.isFinite(v) && v >= 0.5 && v <= 60) pushSettings({ durationMinutes: v });
  };
  $('spyVoteMinutes').onchange = () => {
    const v = Number($('spyVoteMinutes').value);
    if (Number.isFinite(v) && v >= 0.1 && v <= 10) pushSettings({ voteMinutes: v });
  };
  $('ucSeconds').onchange = () => {
    const v = $('ucSeconds').valueAsNumber;
    if (Number.isInteger(v) && v >= 1 && v <= 300) pushSettings({ clueSeconds: v });
  };
  $('ucVoteSeconds').onchange = () => {
    const v = $('ucVoteSeconds').valueAsNumber;
    if (Number.isInteger(v) && v >= 1 && v <= 300) pushSettings({ voteSeconds: v });
  };
  $('mouseSeconds').onchange = () => sendMouseSettings();
  $('mouseVoteSeconds').onchange = () => sendMouseSettings();
  for (const [id, action] of Object.entries({ begin: 'start', take: 'draw' }))
    $(id).onclick = () => send(action);
  $('depart').onclick = () => {
    const prompt = state?.you === -1 ? 'ปิดห้องสำหรับทุกคน?' : !state?.players ? 'ออกจากห้องและทิ้งไพ่ของคุณ?' :
      state.private && state.mode !== 'potion' ? 'ออกจากห้องและยกเลิกรอบนี้สำหรับทุกคน?' : 'ออกจากห้อง?';
    if (confirm(prompt)) send('leave');
  };
  $('peek').onclick = () => {
    if (visible) return cover();
    const cards = games[state.mode].cards;
    visible = true;
    $('cover').hidden = true;
    $('private').hidden = false;
    $('peek').textContent = 'ซ่อนไพ่ของฉัน';
    for (const id of [...state.hand].reverse()) {
      const c = cards[id], item = document.createElement('li'), title = document.createElement('strong');
      item.className = c.y ? 'y' : '';
      title.textContent = c.n;
      item.append(title, document.createElement('br'), c.t);
      $('private').append(item);
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) cover(); else if (session) send('state') });
  addEventListener('pagehide', cover);
  function savedPlayer() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (/^[A-F0-9]{8}$/.test(saved?.code) && /^[a-f0-9]{64}$/.test(saved.token))
        return { code: saved.code, token: saved.token };
    } catch { }
    return null;
  }
  function showResume() {
    const saved = savedPlayer();
    $('resumeRoom').hidden = !saved;
    if (saved) $('resumeRoom').textContent = 'กลับเข้าเกมเดิม · ' + saved.code;
  }
  function resume() {
    if (busy || session) return;
    session = savedPlayer();
    if (!session) return showResume();
    try { sessionStorage.setItem(key, JSON.stringify(session)) } catch { }
    showOnline();
    $('entry').hidden = true;
    message.textContent = 'กำลังกลับเข้าห้อง…';
    send('state');
  }
  $('resumeRoom').onclick = resume;
  showResume();
  try { session = JSON.parse(sessionStorage.getItem(key)) } catch { }
  const inviteCode = /^#join=([A-F0-9]{8})$/i.exec(location.hash)?.[1].toUpperCase();
  if (inviteCode && !session) {
    openEntry(inviteCode);
    history.replaceState(null, '', location.pathname);
  }
  if (session) {
    $('home').hidden = true;
    $('online').hidden = false;
    $('entry').hidden = true;
    $('table').hidden = true;
    message.textContent = 'กำลังกลับเข้าห้อง…';
    send('state');
  }
  $('forget').onclick = () => { if (!busy) exit() };
  function schedulePoll(delay) {
    if (pollTimer !== undefined) clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, delay);
  }
  function poll() {
    const live = liveArena();
    if (session && !document.hidden && !busy) {
      const input = live && SumoUI.input(state);
      if (input) send('sumoMove', false, input);
      else send('state');
    }
    // Fallback when hidden, leaving a round or waiting for another action.
    schedulePoll(live ? 250 : state?.mode === 'potion' && state.phase === 'playing' ? 450 : state?.you === -1 ? 650 : state?.display ? 1000 : 1500);
  }
  if (globalThis.SumoUI) SumoUI.onControl = () => {
    if (liveArena() && !busy) poll();
  };
  schedulePoll(1500);
})();
