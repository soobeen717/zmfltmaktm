(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = 960, H = 540, GROUND = 455, TOTAL_TIME = 90;
  const UPPER_DECK_H = 74;
  const UPPER_DECK_Y = GROUND - UPPER_DECK_H;
  const $ = id => document.getElementById(id);

  const ui = {
    round: $("roundDisplay"),
    life: $("lifeDisplay"),
    score: $("scoreDisplay"),
    time: $("timeDisplay"),
    start: $("startOverlay"),
    transition: $("transitionOverlay"),
    transitionRound: $("transitionRound"),
    transitionTitle: $("transitionTitle"),
    transitionMessage: $("transitionMessage"),
    end: $("endOverlay"),
    endEyebrow: $("endEyebrow"),
    endTitle: $("endTitle"),
    endMessage: $("endMessage"),
    finalScore: $("finalScore"),
    restart: $("restartButton"),
    home: $("homeButton")
  };

  // 전환 오버레이 내부에 장애물 가이드 영역을 동적으로 확보
  const guideContainer = document.createElement("div");
  guideContainer.id = "obstacleGuideStrip";
  guideContainer.style.cssText = [
    "display:none",
    "margin-top:16px",
    "padding:12px 14px",
    "border-radius:14px",
    "background:rgba(7,14,28,0.88)",
    "border:1.5px solid rgba(246,215,139,0.75)",
    "box-shadow:0 8px 24px rgba(0,0,0,0.45)",
    "text-align:center"
  ].join(";");
  if (ui.transition) {
    ui.transition.appendChild(guideContainer);
  }

  let state = "menu";
  let lastTime = 0;
  let elapsed = 0;
  let score = 0;
  let lives = 3;
  let round = 0;
  let worldOffset = 0;
  let round2FallCount = 0;

  let spawnTimer = 1.05;
  let itemTimer = 3.8;
  let reindeerCooldown = 0;
  let transitionTimer = 0;
  let transitionKind = "round";
  let transitionIntroChanged = false;

  let screenShake = 0;
  let flashTimer = 0;
  let failed = false;

  let obstacles = [];
  let items = [];
  let particles = [];
  let snow = [];
  let platforms = [];

  let climbProgress = 0;
  let roofReached = false;
  let climbCameraOffset = 0;

  const keys = { down: false };

  const player = {
    x: 145,
    y: GROUND - 82,
    w: 70,
    h: 82,
    normalH: 82,
    crouchH: 44,
    vy: 0,
    onGround: true,
    crouching: false,
    invincible: 0,
    shield: 0,
    jumpsUsed: 0,
    floorY: GROUND,
    platformId: null
  };

  const roundNames = ["마을길", "철제 비상계단", "밤하늘"];

  const roundTitles = [
    ["마을을 지나 지붕 위로!", "크리스마스 장식과 나무를 피해 달려!"],
    ["도심의 비상계단을 올라가자!", "움직이는 발판을 점프해 지붕까지 올라가!"],
    ["FROST KING이 깨어났다!", "넓어진 2층 평지와 비행 루돌프를 피해!"]
  ];

  const roundObstacleGuides = [
    [
      { type: "tree", name: "트리", tip: "점프로 넘기" },
      { type: "ornament", name: "오너먼트", tip: "점프로 넘기" }
    ],
    [
      { type: "stocking", name: "양말", tip: "발판 위 점프" },
      { type: "gingerbread", name: "진저브레드 쿠키", tip: "발판 위 점프" }
    ],
    [
      { type: "miniSnowman", name: "작은 눈사람", tip: "점프로 넘기" },
      { type: "snowball", name: "눈덩이", tip: "점프로 넘기" },
      { type: "reindeer", name: "2층 평지 & 비행 루돌프", tip: "우→좌 비행 회피" },
      { type: "iceWall", name: "얼음 성벽", tip: "2단 점프 돌파" }
    ]
  ];

  const roundHudNotes = [
    "장애물: 트리 · 오너먼트",
    "장애물: 양말 · 진저브레드 쿠키 (발판 위 점프)",
    "장애물: 작은 눈사람 · 눈덩이 · 넓어진 2층 평지 & 비행 루돌프 · 얼음 성벽"
  ];

  const obstacleGuideCanvases = {};

  const boss = {
    active: false,
    x: 715,
    y: 205,
    phase: "idle",
    timer: 3,
    aimX: 0,
    aimY: 0,
    projectile: null,
    blizzard: false,
    blizzardTimer: 0,
    blizzardCooldown: 3,
    defeated: false,
    nextAppear: 65,
    appearUntil: 0
  };

  let endingTimer = 0;

  const PLATFORM_WIDTH = 270;
  const PLATFORM_HEIGHT = 18;
  const PLATFORM_SPEED = 385;
  const PLATFORM_GAP = 84;
  const ROOF_DISTANCE = 7500;

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.ceil(value));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function currentSpeed() {
    return [830, 1180, 920][round];
  }

  function updateHud() {
    ui.round.textContent = round + 1;
    ui.life.textContent = lives > 0 ? "♥ ".repeat(lives).trim() : "♡";
    ui.score.textContent = String(Math.floor(score)).padStart(5, "0");
    ui.time.textContent = formatTime(TOTAL_TIME - elapsed);
  }

  function initSnow() {
    snow = [];

    for (let i = 0; i < 130; i++) {
      snow.push({
        x: random(0, W),
        y: random(0, H),
        size: random(1, 3.5),
        speed: random(25, 100),
        drift: random(-20, 20)
      });
    }
  }

  // 2라운드 발판 생성
  function createPlatforms() {
    platforms = [];

    const heights = [415, 372, 330, 368, 325, 285, 335, 295];

    for (let i = 0; i < heights.length; i++) {
      platforms.push({
        id: i,
        x: 45 + i * (PLATFORM_WIDTH + PLATFORM_GAP),
        y: heights[i],
        w: PLATFORM_WIDTH,
        h: PLATFORM_HEIGHT
      });
    }

    player.floorY = platforms[0].y;
    player.y = player.floorY - player.h;
    player.platformId = platforms[0].id;
    player.onGround = true;
    player.jumpsUsed = 0;
  }

  function resetBoss() {
    boss.active = false;
    boss.x = 715;
    boss.y = 205;
    boss.phase = "idle";
    boss.timer = 3;
    boss.aimX = 0;
    boss.aimY = 0;
    boss.projectile = null;
    boss.blizzard = false;
    boss.blizzardTimer = 0;
    boss.blizzardCooldown = 3;
    boss.defeated = false;
    boss.nextAppear = 65;
    boss.appearUntil = 0;
  }

  function resetGame() {
    elapsed = 0;
    score = 0;
    lives = 3;
    round = 0;
    worldOffset = 0;
    round2FallCount = 0;

    spawnTimer = 1.05;
    itemTimer = 3.8;
    reindeerCooldown = 0;
    transitionTimer = 0;
    transitionKind = "round";
    transitionIntroChanged = false;

    screenShake = 0;
    flashTimer = 0;
    failed = false;

    obstacles = [];
    items = [];
    particles = [];

    player.h = player.normalH;
    player.y = GROUND - player.h;
    player.vy = 0;
    player.onGround = true;
    player.crouching = false;
    player.invincible = 0;
    player.shield = 0;
    player.jumpsUsed = 0;
    player.floorY = GROUND;
    player.platformId = null;

    climbProgress = 0;
    roofReached = false;
    climbCameraOffset = 0;

    keys.down = false;
    endingTimer = 0;

    platforms = [];
    resetBoss();
    initSnow();
    updateHud();
  }

  function renderGuideStripForRound(targetRound) {
    const list = roundObstacleGuides[targetRound] || [];
    guideContainer.innerHTML = "";

    if (!list.length) {
      guideContainer.style.display = "none";
      return;
    }

    guideContainer.style.display = "block";

    const heading = document.createElement("div");
    heading.textContent = `ROUND ${targetRound + 1} · ${roundNames[targetRound]} 주요 장애물`;
    heading.style.cssText = "font-size:13px;font-weight:700;color:#ffe59e;margin-bottom:10px;";
    guideContainer.appendChild(heading);

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;justify-content:center;flex-wrap:wrap;";

    list.forEach(entry => {
      const card = document.createElement("div");
      card.style.cssText = [
        "width:128px",
        "padding:8px 6px",
        "border-radius:10px",
        "background:rgba(255,255,255,0.08)",
        "border:1px solid rgba(255,255,255,0.16)",
        "display:flex",
        "flex-direction:column",
        "align-items:center",
        "gap:4px"
      ].join(";");

      const preview = document.createElement("canvas");
      preview.width = 112;
      preview.height = 72;
      preview.style.cssText = "width:112px;height:72px;display:block;";
      const pctx = preview.getContext("2d");
      const srcCanvas = obstacleGuideCanvases[entry.type];
      if (srcCanvas) {
        pctx.drawImage(srcCanvas, 0, 0, preview.width, preview.height);
      }

      const title = document.createElement("div");
      title.textContent = entry.name;
      title.style.cssText = "font-size:12.5px;font-weight:700;color:#ffffff;";

      const tip = document.createElement("div");
      tip.textContent = entry.tip;
      tip.style.cssText = "font-size:11px;font-weight:600;color:#f7dc94;";

      card.appendChild(preview);
      card.appendChild(title);
      card.appendChild(tip);
      row.appendChild(card);
    });

    guideContainer.appendChild(row);
  }

  function openRoundTransition(targetRound) {
    round = targetRound;
    if (round === 1) {
      round2FallCount = 0;
    }
    state = "transition";
    transitionKind = "round";
    transitionIntroChanged = true;
    transitionTimer = 1.35;

    ui.transitionRound.textContent = `ROUND ${round + 1} · ${roundNames[round]}`;
    ui.transitionTitle.textContent = roundTitles[round][0];
    ui.transitionMessage.textContent = roundTitles[round][1];
    renderGuideStripForRound(round);
    ui.transition.classList.remove("hidden");

    obstacles = [];
    items = [];
    reindeerCooldown = 0;
    spawnTimer = round === 0 ? 1.05 : 1.45;
    itemTimer = 2.8;

    player.floorY = GROUND;
    player.y = GROUND - player.h;
    player.vy = 0;
    player.onGround = true;
    player.crouching = false;
    player.jumpsUsed = 0;
    player.platformId = null;

    if (round === 1) {
      climbProgress = 0;
      roofReached = false;
      climbCameraOffset = 0;
      createPlatforms();
    } else {
      platforms = [];
    }

    if (round === 2) {
      resetBoss();
    }

    updateHud();
  }

  function startGame() {
    if (state === "playing" || state === "transition") return;

    resetGame();
    ui.start.classList.add("hidden");
    ui.end.classList.add("hidden");
    openRoundTransition(0);

    lastTime = performance.now();
  }

  // 처음 화면(타이틀)으로 돌아가기
  function goHome() {
    resetGame();
    state = "menu";
    keys.down = false;
    obstacles = [];
    items = [];
    particles = [];
    guideContainer.style.display = "none";
    ui.transition.classList.add("hidden");
    ui.end.classList.add("hidden");
    ui.start.classList.remove("hidden");
    ui.home.blur();
    updateHud();
  }

  function showEnding() {
    state = "ending";
    endingTimer = 0;
    guideContainer.style.display = "none";
    ui.end.classList.add("hidden");

    obstacles = [];
    items = [];
    particles = [];
  }

  function finishGame(won) {
    state = "over";
    failed = !won;
    guideContainer.style.display = "none";

    ui.endEyebrow.textContent = won ? "MERRY CHRISTMAS!" : "TRY AGAIN";

    ui.endTitle.textContent = won
      ? "산타와 함께하는 크리스마스!"
      : "아쉽지만 다시 도전해 보자!";

    ui.endMessage.textContent = won
      ? "모든 선물을 전달했어. 메리 크리스마스!"
      : "장애물을 피해 선물을 다시 산타에게 가져다주자!";

    ui.finalScore.textContent = Math.floor(score);
    ui.end.classList.remove("hidden");
  }

  function burst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x, y,
        vx: random(-150, 150),
        vy: random(-180, 60),
        life: random(0.25, 0.65),
        maxLife: 0.65,
        color,
        size: random(3, 6)
      });
    }
  }

  function jump() {
    if (state !== "playing") return;

    // 점프 입력 시 슬라이드 상태 해제
    if (player.crouching) {
      player.crouching = false;
      player.h = player.normalH;
      if (player.onGround) {
        player.y = player.floorY - player.h;
      }
    }

    if (player.onGround) {
      player.jumpsUsed = 0;
    }

    if (player.jumpsUsed >= 2) return;

    const firstJump = round === 2 ? -845 : -695;
    const secondJump = round === 2 ? -800 : -635;

    player.vy = player.jumpsUsed === 0 ? firstJump : secondJump;
    player.y = Math.min(player.y, player.floorY - player.h - 2);
    player.onGround = false;
    player.platformId = null;
    player.jumpsUsed++;

    burst(player.x + 35, player.y + player.h, "#eaf5ff", 5);
  }

  function crouch(active) {
    if (state !== "playing" || round === 1) return;

    const wantCrouch = Boolean(active && player.onGround);
    if (player.crouching === wantCrouch) return;

    player.crouching = wantCrouch;
    player.h = player.crouching ? player.crouchH : player.normalH;

    if (player.onGround) {
      player.y = player.floorY - player.h;
    }
  }

  function damage() {
    if (player.invincible > 0) return;

    if (player.shield > 0) {
      player.shield = 0;
      player.invincible = 0.8;
      burst(player.x + 35, player.y + 35, "#8ce8ff", 16);
      return;
    }

    lives--;
    player.invincible = 1.4;
    screenShake = 0.2;
    flashTimer = 0.15;

    burst(player.x + 35, player.y + 35, "#ffdb9a", 15);
    updateHud();

    if (lives <= 0) finishGame(false);
  }

  function fallGameOver() {
    if (state !== "playing") return;

    lives = 0;
    updateHud();
    burst(player.x + 35, player.y + 35, "#d9efff", 22);
    finishGame(false);
  }

  function handleRound2Fall() {
    if (state !== "playing") return;

    round2FallCount++;
    if (round2FallCount >= 2) {
      fallGameOver();
      return;
    }

    lives = Math.max(0, lives - 1);
    updateHud();

    if (lives <= 0) {
      burst(player.x + 35, player.y + 35, "#d9efff", 22);
      finishGame(false);
      return;
    }

    const safePlatform =
      platforms.find(p => p.x + p.w > player.x + 40 && p.x < W - 80) ||
      platforms[0];

    if (safePlatform) {
      player.floorY = safePlatform.y;
      player.platformId = safePlatform.id;
    } else {
      player.floorY = GROUND;
      player.platformId = null;
    }

    player.h = player.normalH;
    player.crouching = false;
    player.y = player.floorY - player.h;
    player.vy = 0;
    player.onGround = true;
    player.jumpsUsed = 0;
    player.invincible = 1.2;
    screenShake = 0.18;
    flashTimer = 0.12;

    burst(player.x + 35, player.y + 35, "#d9efff", 16);
  }

  function isClearSpawnArea(x, y, w, h, padX = 160, padY = 65) {
    for (const o of obstacles) {
      if (
        x - padX < o.x + o.w &&
        x + w + padX > o.x &&
        y - padY < o.y + o.h &&
        y + h + padY > o.y
      ) {
        return false;
      }
    }

    for (const item of items) {
      if (
        x - padX < item.x + item.w &&
        x + w + padX > item.x &&
        y - padY < item.y + item.h &&
        y + h + padY > item.y
      ) {
        return false;
      }
    }

    return true;
  }

  // 3라운드 오르막 → 넓어진 2층 평지 → 내리막 표면 높이 계산
  function getUpperSnowSurfaceYAt(o, worldX) {
    const startX = o.x;
    const rampUpEnd = startX + o.rampUpW;
    const deckEnd = rampUpEnd + o.deckW;
    const endX = deckEnd + o.rampDownW;

    if (worldX < startX || worldX > endX) return null;

    if (worldX <= rampUpEnd) {
      const t = Math.max(0, Math.min(1, (worldX - startX) / o.rampUpW));
      return GROUND - UPPER_DECK_H * t;
    }

    if (worldX <= deckEnd) {
      return UPPER_DECK_Y;
    }

    const t = Math.max(0, Math.min(1, (worldX - deckEnd) / o.rampDownW));
    return UPPER_DECK_Y + UPPER_DECK_H * t;
  }

  // 장애물 생성 (루돌프는 화면에 1마리만 등장)
  function spawnObstacle() {
    const r = Math.random();
    let type;

    if (round === 0) {
      type = r < 0.52 ? "tree" : "ornament";
    } else if (round === 1) {
      type = r < 0.5 ? "stocking" : "gingerbread";
    } else {
      const hasReindeer = obstacles.some(existing => existing.type === "reindeer");
      const canSpawnReindeer = !boss.active && !hasReindeer && reindeerCooldown <= 0;

      if (canSpawnReindeer && r < 0.45) {
        type = "reindeer";
      } else if (r < 0.65) {
        type = "miniSnowman";
      } else if (r < 0.85) {
        type = "snowball";
      } else {
        type = "iceWall";
      }
    }

    const spawnX = round === 1 ? W + 70 : W + 220;

    const o = {
      type,
      x: spawnX,
      prevX: spawnX,
      y: 0,
      w: 0,
      h: 0,
      passed: false,
      phase: random(0, 6),
      floorY: GROUND,
      spikeTriggered: false,
      spikeTimer: 0,
      spikeHeight: 0,
      platformId: null,
      deckObstacle: null
    };

    if (round === 0) {
      if (type === "tree") {
        o.w = 86;
        o.h = 130;
        o.y = GROUND - o.h;
      } else {
        o.w = 65;
        o.h = 67;
        o.y = GROUND - o.h;
      }

      if (!isClearSpawnArea(o.x, o.y, o.w, o.h, 235, 85)) {
        spawnTimer = 0.55;
        return;
      }
    }

    if (round === 1) {
      const available = platforms.filter(p =>
        p.x > player.x + 250 &&
        p.x < W - 40 &&
        !obstacles.some(existing => existing.platformId === p.id)
      );

      if (available.length) {
        const p = available[Math.floor(Math.random() * available.length)];

        o.platformId = p.id;
        o.x = p.x + random(85, 140);
        o.prevX = o.x;

        if (type === "stocking") {
          o.w = 54;
          o.h = 75;
          o.y = p.y - 78;
        } else {
          o.w = 48;
          o.h = 58;
          o.y = p.y - o.h;
        }
      } else {
        spawnTimer = 0.6;
        return;
      }
    }

    if (round === 2) {
      if (type === "miniSnowman") {
        o.w = 76;
        o.h = 82;
        o.y = GROUND - o.h;
      } else if (type === "snowball") {
        o.w = 82;
        o.h = 74;
        o.y = GROUND - o.h;
      } else if (type === "reindeer") {
        // 오르막(110px) + 넓은 2층 평지(720px) + 내리막(110px)
        const rampUpW = 110;
        const deckW = 1260; // 루돌프와 눈덩이 간격 확보
        const rampDownW = 110;
        o.rampUpW = rampUpW;
        o.deckW = deckW;
        o.rampDownW = rampDownW;
        o.w = rampUpW + deckW + rampDownW;
        o.h = UPPER_DECK_H;
        o.y = UPPER_DECK_Y;

        // 2층 눈 장애물은 루돌프 뒤쪽(평지 뒷부분)에 배치
        const obsW = 62;
        const obsH = 54;
        const obsLocalX = 1060;
        o.deckObstacle = {
          type: "snowball",
          localX: obsLocalX,
          w: obsW,
          h: obsH,
          y: UPPER_DECK_Y - obsH
        };

        // 2층 평지 상공에서 오른쪽에서 왼쪽으로 날아오는 단일 루돌프
        o.reindeerW = 122;
        o.reindeerH = 66;
        o.reindeerStartOffsetX = 800;
        o.reindeerSpeed = 240;
        o.reindeerTravel = 0;
        o.reindeerBaseY = UPPER_DECK_Y - 112; // 서 있으면 부딪히고 슬라이드하면 통과
        o.reindeerX = o.x + o.reindeerStartOffsetX;
        o.reindeerY = o.reindeerBaseY;
      } else {
        o.w = 148;
        o.h = 172;
        o.y = GROUND - o.h;
      }

      const padX = type === "iceWall" ? 360 : type === "reindeer" ? 380 : 255;
      if (!isClearSpawnArea(o.x, o.y, o.w, o.h, padX, 95)) {
        spawnTimer = 0.6;
        return;
      }

      if (type === "reindeer") {
        reindeerCooldown = 6.5;
      }
    }

    obstacles.push(o);
  }

  // 아이템을 한 개씩 생성하되 등장 빈도만 높임
  function spawnItem() {
    let type;
    const r = Math.random();
    if (lives < 3 && r < 0.52) type = "heart";
    else if (r < 0.36) type = "heart";
    else if (r < 0.7) type = "shield";
    else type = "star";

    let floorY = GROUND;
    let x = W + 110;
    let platformId = null;

    if (round === 1 && platforms.length) {
      const available = platforms.filter(p =>
        p.x > player.x + 190 &&
        p.x < W - 30 &&
        !items.some(existing => existing.platformId === p.id)
      );

      if (!available.length) {
        itemTimer = 0.8;
        return;
      }

      const p = available[Math.floor(Math.random() * available.length)];
      floorY = p.y;
      x = p.x + random(75, 145);
      platformId = p.id;
    }

    const y = floorY - random(92, 138);

    items.push({
      type,
      x,
      y,
      w: 42,
      h: 42,
      phase: random(0, 6),
      platformMode: round === 1,
      platformId
    });
  }

  function playerBox() {
    return {
      x: player.x + 12,
      y: player.y + (player.crouching ? 4 : 9),
      w: player.w - 24,
      h: player.h - (player.crouching ? 8 : 15)
    };
  }

  function getDeckObstacleWorldX(o, baseX) {
    if (!o.deckObstacle) return null;
    return baseX + o.rampUpW + o.deckObstacle.localX;
  }

  // 오른쪽(큰 X)에서 왼쪽(작은 X)으로 날아오는 단일 루돌프 위치 계산
  function getReindeerPosAt(o, baseX, phase) {
    const startOff = o.reindeerStartOffsetX ?? ((o.rampUpW ?? 110) + (o.deckW ?? 720) - 30);
    const travel = o.reindeerTravel ?? 0;
    const by = o.reindeerBaseY ?? (UPPER_DECK_Y - 112);

    const rx = baseX + startOff - travel;
    const ry = by + Math.sin(phase * 1.4) * 12;

    return {
      x: rx,
      y: ry
    };
  }

  function obstacleBoxAt(o, x) {
    if (o.type === "tree") {
      return { x: x + 20, y: o.y + 43, w: 46, h: 86 };
    }

    if (o.type === "ornament") {
      return { x: x + 8, y: o.y + 8, w: o.w - 16, h: o.h - 8 };
    }

    if (o.type === "stocking") {
      return { x: x + 8, y: o.y + 12, w: o.w - 16, h: o.h - 15 };
    }

    if (o.type === "gingerbread") {
      return { x: x + 5, y: o.y + 5, w: o.w - 10, h: o.h - 8 };
    }

    if (o.type === "iceWall") {
      return { x: x + 24, y: o.y + 38, w: o.w - 48, h: o.h - 38 };
    }

    if (o.type === "snowball") {
      return { x: x + 8, y: o.y + 10, w: o.w - 16, h: o.h - 10 };
    }

    if (o.type === "miniSnowman") {
      return { x: x + 8, y: o.y + 6, w: o.w - 16, h: o.h - 8 };
    }

    if (o.type === "reindeer") {
      const pos = getReindeerPosAt(o, x, o.phase);
      const rw = o.reindeerW ?? 122;
      const rh = o.reindeerH ?? 66;
      return {
        x: pos.x + 14,
        y: pos.y + 12,
        w: rw - 28,
        h: rh - 22
      };
    }

    return { x: x + 10, y: o.y + 10, w: o.w - 20, h: o.h - 10 };
  }

  function deckObstacleBoxAt(o, x) {
    const d = o.deckObstacle;
    if (!d) return null;
    const ox = getDeckObstacleWorldX(o, x);
    return {
      x: ox + 8,
      y: d.y + 8,
      w: d.w - 16,
      h: d.h - 10
    };
  }

  function overlaps(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function sweptObstacleBox(o) {
    const current = obstacleBoxAt(o, o.x);
    const previous = obstacleBoxAt(o, o.prevX);

    const left = Math.min(previous.x, current.x);
    const right = Math.max(previous.x + previous.w, current.x + current.w);
    const top = Math.min(previous.y, current.y);
    const bottom = Math.max(previous.y + previous.h, current.y + current.h);

    return {
      x: left,
      y: top,
      w: right - left,
      h: bottom - top
    };
  }

  function sweptDeckObstacleBox(o) {
    const current = deckObstacleBoxAt(o, o.x);
    const previous = deckObstacleBoxAt(o, o.prevX);
    if (!current || !previous) return null;

    const left = Math.min(previous.x, current.x);
    const right = Math.max(previous.x + previous.w, current.x + current.w);
    const top = Math.min(previous.y, current.y);
    const bottom = Math.max(previous.y + previous.h, current.y + current.h);

    return {
      x: left,
      y: top,
      w: right - left,
      h: bottom - top
    };
  }

  // 보스
  function startBoss() {
    if (boss.active) return;

    boss.active = true;
    boss.phase = "idle";
    boss.timer = 2.0;
    boss.blizzardCooldown = 0.8;
    boss.appearUntil = elapsed + random(7.5, 9.5);

    obstacles = [];
    spawnTimer = 2.1;
  }

  function updateBoss(dt) {
    if (!boss.active || boss.defeated) return;

    boss.y = 205 + Math.sin(performance.now() / 420) * 6;
    boss.blizzardCooldown -= dt;

    if (boss.blizzardCooldown <= 0 && !boss.blizzard) {
      boss.blizzard = true;
      boss.blizzardTimer = 3.2;
      boss.blizzardCooldown = 7.0;
    }

    if (boss.blizzard) {
      boss.blizzardTimer -= dt;
      if (boss.blizzardTimer <= 0) boss.blizzard = false;
    }

    if (boss.projectile) {
      const shot = boss.projectile;

      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;

      const shotBox = {
        x: shot.x - 16,
        y: shot.y - 16,
        w: 32,
        h: 32
      };

      if (overlaps(playerBox(), shotBox)) {
        damage();
        boss.projectile = null;
      } else if (
        shot.life <= 0 ||
        shot.x < -60 ||
        shot.x > W + 60 ||
        shot.y < -60 ||
        shot.y > H + 60
      ) {
        boss.projectile = null;
      }
    }

    boss.timer -= dt;

    if (boss.phase === "idle" && boss.timer <= 0) {
      boss.phase = "warning";
      boss.timer = 0.95;
      boss.aimX = player.x + player.w * 0.5;
      boss.aimY = player.y + player.h * 0.5;
    } else if (boss.phase === "warning" && boss.timer <= 0) {
      boss.phase = "attack";
      boss.timer = 0.45;

      const originX = boss.x - 118;
      const originY = boss.y + 88;
      const dx = boss.aimX - originX;
      const dy = boss.aimY - originY;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const speed = 760;

      boss.projectile = {
        x: originX,
        y: originY,
        vx: dx / distance * speed,
        vy: dy / distance * speed,
        life: 2.2,
        rotation: Math.atan2(dy, dx)
      };
    } else if (boss.phase === "attack" && boss.timer <= 0) {
      boss.phase = "idle";
      boss.timer = random(2.8, 3.8);
    }
  }

  function findPlatformUnderPlayer(prevBottom, currBottom) {
    const footLeft = player.x + 8;
    const footRight = player.x + player.w - 8;

    for (const p of platforms) {
      const horizontalOverlap = footRight > p.x && footLeft < p.x + p.w;
      const crossedTop = prevBottom <= p.y + 22 && currBottom >= p.y - 2 && currBottom <= p.y + 56;

      if (horizontalOverlap && crossedTop) {
        return p;
      }
    }

    return null;
  }

  function findUpperSnowSurfaceUnderPlayer(prevBottom, currBottom) {
    const centerX = player.x + player.w * 0.5;

    for (const o of obstacles) {
      if (o.type !== "reindeer") continue;
      const surfY = getUpperSnowSurfaceYAt(o, centerX);
      if (surfY === null || surfY >= GROUND - 1) continue;

      if (prevBottom <= surfY + 26 && currBottom >= surfY - 3 && currBottom <= surfY + 46) {
        return surfY;
      }
    }

    return null;
  }

  // 2라운드: 발판 이동 및 낙하 판정 일치
  function updateClimbPlatforms(dt) {
    if (round !== 1) return;

    const movement = PLATFORM_SPEED * dt;

    climbProgress += movement;
    worldOffset += movement;
    climbCameraOffset += movement * 0.48;

    for (const p of platforms) {
      p.x -= movement;
    }

    for (const o of obstacles) {
      o.prevX = o.x;
      o.x -= movement;

      const platform = platforms.find(p => p.id === o.platformId);

      if (platform) {
        o.y = platform.y - (o.type === "stocking" ? 78 : o.h);
      }
    }

    for (const item of items) {
      if (item.platformMode) {
        item.x -= movement;

        const platform = platforms.find(p => p.id === item.platformId);

        if (platform) {
          item.y = platform.y - 115;
        }
      }
    }

    for (const p of platforms) {
      if (p.x + p.w < -10) {
        const rightmost = Math.max(...platforms.map(item => item.x));
        const latePhase = climbProgress > ROOF_DISTANCE * 0.5;
        const extraGap = latePhase ? random(10, 22) : random(4, 14);

        p.x = Math.max(rightmost + PLATFORM_WIDTH + PLATFORM_GAP + extraGap, W + 20);

        const previousHeight = platforms
          .filter(item => item.x < p.x)
          .sort((a, b) => b.x - a.x)[0]?.y ?? 340;

        const maxStep = latePhase ? 32 : 40;
        const heightChange = random(-maxStep, maxStep);
        p.y = Math.max(265, Math.min(415, previousHeight + heightChange));

        obstacles = obstacles.filter(o => o.platformId !== p.id);
        items = items.filter(item => item.platformId !== p.id);
      }
    }

    if (climbProgress >= ROOF_DISTANCE && !roofReached) {
      roofReached = true;
      score += 250;
      updateHud();
      enterNextRound();
    }
  }

  function updatePlayer(dt) {
    if (round === 1 && player.onGround) {
      const footLeft = player.x + 8;
      const footRight = player.x + player.w - 8;
      const currentPlatform = platforms.find(p => p.id === player.platformId);

      if (
        !currentPlatform ||
        footRight <= currentPlatform.x ||
        footLeft >= currentPlatform.x + currentPlatform.w
      ) {
        player.onGround = false;
        player.platformId = null;
        player.vy = Math.max(player.vy, 35);
      } else {
        player.floorY = currentPlatform.y;
        player.y = currentPlatform.y - player.h;
      }
    } else if (round === 2 && player.onGround) {
      const centerX = player.x + player.w * 0.5;
      let nextFloorY = GROUND;

      for (const o of obstacles) {
        if (o.type !== "reindeer") continue;
        const surfY = getUpperSnowSurfaceYAt(o, centerX);
        if (surfY !== null && surfY < nextFloorY) {
          nextFloorY = surfY;
        }
      }

      if (nextFloorY > player.floorY + 2) {
        player.onGround = false;
        player.floorY = nextFloorY;
        player.vy = Math.max(player.vy, 40);
      } else {
        player.floorY = nextFloorY;
        player.y = player.floorY - player.h;
      }
    }

    if (!player.onGround) {
      const prevBottom = player.y + player.h;
      const gravity = round === 2 ? 1950 : 2050;
      player.vy += gravity * dt;
      player.y += player.vy * dt;

      if (player.vy > 0) {
        const currBottom = player.y + player.h;

        if (round === 1) {
          const landing = findPlatformUnderPlayer(prevBottom, currBottom);

          if (landing) {
            player.y = landing.y - player.h;
            player.vy = 0;
            player.onGround = true;
            player.floorY = landing.y;
            player.platformId = landing.id;
            player.jumpsUsed = 0;
          }
        } else {
          const upperSurfY = round === 2 ? findUpperSnowSurfaceUnderPlayer(prevBottom, currBottom) : null;

          if (upperSurfY !== null) {
            player.y = upperSurfY - player.h;
            player.vy = 0;
            player.onGround = true;
            player.floorY = upperSurfY;
            player.platformId = null;
            player.jumpsUsed = 0;
          } else if (currBottom >= GROUND) {
            player.y = GROUND - player.h;
            player.vy = 0;
            player.onGround = true;
            player.floorY = GROUND;
            player.platformId = null;
            player.jumpsUsed = 0;
          }
        }
      }
    } else {
      player.jumpsUsed = 0;
      player.y = player.floorY - player.h;
    }

    if (round === 1 && player.y > H + 10) {
      handleRound2Fall();
      return;
    }

    player.invincible = Math.max(0, player.invincible - dt);
    player.shield = Math.max(0, player.shield - dt);
  }

  function updateObstacles(dt) {
    for (const o of obstacles) {
      o.prevX = o.x;

      if (round !== 1) {
        o.x -= currentSpeed() * dt;
        if (o.type === "reindeer") {
          o.reindeerTravel = (o.reindeerTravel ?? 0) + (o.reindeerSpeed ?? 240) * dt;
          const pos = getReindeerPosAt(o, o.x, o.phase);
          o.reindeerX = pos.x;
          o.reindeerY = pos.y;
        }
      }

      o.phase += dt * 5;

      // 기습 돌출 연출은 작은 눈사람(miniSnowman)에만 적용
      if (o.type === "miniSnowman") {
        if (!o.spikeTriggered && o.x < player.x + 255) {
          o.spikeTriggered = true;
          o.spikeTimer = 0;
        }

        if (o.spikeTriggered && o.spikeTimer < 0.95) {
          o.spikeTimer += dt;
          const t = o.spikeTimer;

          if (t < 0.18) {
            o.spikeHeight = 76 * (t / 0.18);
          } else if (t < 0.62) {
            o.spikeHeight = 76;
          } else {
            o.spikeHeight = 76 * Math.max(0, 1 - (t - 0.62) / 0.33);
          }
        } else {
          o.spikeHeight = 0;
        }
      }

      if (!o.passed && o.x + o.w < player.x) {
        o.passed = true;
        score += 12;
      }

      const collisionBox = sweptObstacleBox(o);
      const deckCollisionBox = o.type === "reindeer" ? sweptDeckObstacleBox(o) : null;

      if (overlaps(playerBox(), collisionBox) || (deckCollisionBox && overlaps(playerBox(), deckCollisionBox))) {
        if (round === 1) {
          const platform = platforms.find(p => p.id === o.platformId);

          if (!platform || !player.onGround || player.platformId !== platform.id) {
            continue;
          }
        }

        damage();
        if (state !== "playing") return;
      }
    }

    obstacles = obstacles.filter(o => o.x + o.w > -140);
  }

  function updateItems(dt) {
    for (const item of items) {
      if (round !== 1) {
        item.x -= currentSpeed() * dt;
      }

      item.phase += dt * 4;

      const box = {
        x: item.x,
        y: item.y + Math.sin(item.phase) * 5,
        w: item.w,
        h: item.h
      };

      if (overlaps(playerBox(), box)) {
        if (item.type === "heart") {
          if (lives < 3) {
            lives += 1;
            score += 45;
          } else {
            score += 200; // 생명이 가득 차 있으면 점수로 전환
          }
        } else if (item.type === "shield") {
          player.shield = 6;
          score += 40;
          burst(player.x + 35, player.y + 35, "#8ce8ff", 18);
        } else if (item.type === "star") {
          score += 160;
        }

        item.collected = true;
        burst(item.x + 20, item.y + 20, "#ffe58b", 12);
        updateHud();
      }
    }

    items = items.filter(i => {
      if (i.collected) return false;
      return i.x + i.w > -40;
    });
  }

  function updateSnow(dt) {
    for (const flake of snow) {
      flake.x += (flake.drift - (round === 2 ? 65 : 0)) * dt;
      flake.y += flake.speed * dt * (boss.blizzard ? 4 : 1);

      if (flake.y > H + 5) {
        flake.y = -5;
        flake.x = random(0, W);
      }

      if (flake.x < -5) flake.x = W + 5;
    }
  }

  function updateParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 350 * dt;
      p.life -= dt;
    }

    particles = particles.filter(p => p.life > 0);
  }

  function updateEnding(dt) {
    endingTimer += dt;
    if (endingTimer >= 5.2) finishGame(true);
  }

  function enterNextRound() {
    if (round >= 2 || state !== "playing") return;
    openRoundTransition(round + 1);
  }

  function update(dt) {
    if (state === "ending") {
      updateEnding(dt);
      return;
    }

    if (state === "transition") {
      updateSnow(dt);
      transitionTimer -= dt;

      if (
        transitionKind === "round" &&
        !transitionIntroChanged &&
        transitionTimer <= 0.65
      ) {
        transitionIntroChanged = true;
        ui.transitionRound.textContent =
          `ROUND ${round + 1} · ${roundNames[round]}`;
        ui.transitionTitle.textContent = roundTitles[round][0];
        ui.transitionMessage.textContent = roundTitles[round][1];
      }

      if (transitionTimer <= 0) {
        guideContainer.style.display = "none";
        ui.transition.classList.add("hidden");

        if (transitionKind === "final") {
          showEnding();
        } else {
          state = "playing";
        }
      }
      return;
    }

    if (state !== "playing") return;

    elapsed += dt;
    reindeerCooldown = Math.max(0, reindeerCooldown - dt);

    if (round === 0 && elapsed >= 25) {
      enterNextRound();
      return;
    }

    if (round === 1) {
      updateClimbPlatforms(dt);
      if (state !== "playing") return;
    }

    if (round === 2 && elapsed >= TOTAL_TIME) {
      elapsed = TOTAL_TIME;
      updateHud();

      state = "transition";
      transitionKind = "final";
      transitionIntroChanged = true;
      transitionTimer = 1.35;
      guideContainer.style.display = "none";

      ui.transitionRound.textContent = "ROUND 3 CLEAR";
      ui.transitionTitle.textContent = "모든 라운드 클리어!";
      ui.transitionMessage.textContent = "산타에게 선물을 전달하러 가자!";
      ui.transition.classList.remove("hidden");

      obstacles = [];
      items = [];
      boss.blizzard = false;
      boss.projectile = null;
      return;
    }

    if (round !== 1) {
      crouch(keys.down);
    }

    updatePlayer(dt);
    if (state !== "playing") return;

    if (
      round === 2 &&
      !boss.active &&
      !boss.defeated &&
      elapsed >= boss.nextAppear
    ) {
      startBoss();
    }

    if (round === 2 && boss.active) {
      updateBoss(dt);

      if (elapsed >= boss.appearUntil) {
        boss.active = false;
        boss.blizzard = false;
        boss.projectile = null;
        boss.nextAppear = elapsed + random(9, 13);
        boss.phase = "idle";
      }
    }

    updateSnow(dt);

    if (round !== 1) {
      worldOffset += currentSpeed() * dt;

      spawnTimer -= dt;

      if (spawnTimer <= 0) {
        if (!boss.active || Math.random() < 0.45) {
          spawnObstacle();
        }

        const intervals = [1.45, 1.45, 1.75];
        spawnTimer = random(intervals[round], intervals[round] + 0.45);
      }
    } else {
      spawnTimer -= dt;

      if (spawnTimer <= 0) {
        spawnObstacle();
        spawnTimer = random(1.65, 2.25);
      }
    }

    // 아이템을 한 개씩 생성하되 등장 주기만 단축
    itemTimer -= dt;

    if (itemTimer <= 0) {
      spawnItem();
      itemTimer = random(4.5, 6.2);
    }

    updateObstacles(dt);
    if (state !== "playing") return;

    updateItems(dt);

    screenShake = Math.max(0, screenShake - dt);
    flashTimer = Math.max(0, flashTimer - dt);

    score += dt * (round + 1) * 3;
    updateHud();
  }

  // 하늘과 초승달
  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    if (round === 0) {
      gradient.addColorStop(0, "#101e36");
      gradient.addColorStop(0.62, "#233a54");
      gradient.addColorStop(1, "#49627d");
    } else if (round === 1) {
      gradient.addColorStop(0, "#243e69");
      gradient.addColorStop(1, "#91b5d6");
    } else {
      gradient.addColorStop(0, "#070c1c");
      gradient.addColorStop(0.65, "#121d38");
      gradient.addColorStop(1, "#223354");
    }

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    const crescentMaskColor = round === 0 ? "#182b47" : round === 2 ? "#0d162c" : "#446a9c";
    ctx.fillStyle = round === 0 ? "#f0d798" : round === 2 ? "#dce8ff" : "#ffe9b3";
    ctx.beginPath();
    ctx.arc(790, 86, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = crescentMaskColor;
    ctx.beginPath();
    ctx.arc(805, 75, 31, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 55; i++) {
      const x = (i * 173 + 37) % W;
      const y = (i * 79 + 23) % 250;
      ctx.fillStyle = i % 5 === 0 ? "#d9be7c" : "#c5d1eb";
      ctx.fillRect(x, y, 3, 3);
    }
  }

  function drawPineTree(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#292025";
    ctx.fillRect(29, 82, 14, 43);

    const tiers = [
      [[36, 0], [3, 58], [69, 58]],
      [[36, 31], [-5, 96], [77, 96]],
      [[36, 63], [-13, 126], [85, 126]]
    ];

    tiers.forEach((p, i) => {
      ctx.fillStyle = round === 0
        ? ["#0b2621", "#081f1c", "#051917"][i]
        : ["#17483e", "#123d3a", "#0d352f"][i];
      ctx.beginPath();
      ctx.moveTo(...p[0]);
      ctx.lineTo(...p[1]);
      ctx.lineTo(...p[2]);
      ctx.closePath();
      ctx.fill();
    });

    ctx.restore();
  }

  function drawBackgroundTrees() {
    for (let i = 0; i < 7; i++) {
      const x = i * 180 - (worldOffset * 0.23 % 180);
      drawPineTree(x, 330 + (i % 2) * 12, 1.05);
    }
  }

  // 눈밭 바닥
  function drawSnowGround() {
    ctx.fillStyle = round === 0 ? "#8fa8c2" : round === 2 ? "#7a95b5" : "#eaf3ff";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    ctx.fillStyle = round === 0 ? "#6583a3" : round === 2 ? "#4e6887" : "#b8d2ee";
    ctx.fillRect(0, GROUND + 12, W, 8);
  }

  function drawVillageBackground() {
    drawSky();

    for (let i = 0; i < 8; i++) {
      const x = i * 150 - (worldOffset * 0.12 % 150);

      ctx.fillStyle = "#24354f";
      ctx.beginPath();
      ctx.moveTo(x - 30, 350);
      ctx.lineTo(x + 45, 245 + (i % 3) * 18);
      ctx.lineTo(x + 125, 350);
      ctx.fill();
    }

    for (let i = 0; i < 7; i++) {
      const x = i * 175 - (worldOffset * 0.28 % 175);
      const y = 300 + (i % 2) * 18;

      ctx.fillStyle = "#10192b";
      ctx.fillRect(x - 4, y + 3, 136, 151);

      ctx.fillStyle = i % 2 ? "#59252b" : "#263147";
      ctx.fillRect(x, y + 8, 128, 146);

      ctx.fillStyle = "#111929";
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 12);
      ctx.lineTo(x + 64, y - 67);
      ctx.lineTo(x + 141, y + 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#839bb8";
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 5);
      ctx.lineTo(x + 64, y - 62);
      ctx.lineTo(x + 133, y + 5);
      ctx.lineTo(x + 120, y + 1);
      ctx.lineTo(x + 64, y - 49);
      ctx.lineTo(x + 7, y + 1);
      ctx.closePath();
      ctx.fill();

      for (const wx of [x + 20, x + 79]) {
        ctx.fillStyle = "#a68546";
        ctx.fillRect(wx - 3, y + 38, 31, 39);
        ctx.fillStyle = "#c9ae6b";
        ctx.fillRect(wx, y + 41, 25, 33);
        ctx.fillStyle = "#5c3d36";
        ctx.fillRect(wx + 11, y + 41, 3, 33);
        ctx.fillRect(wx, y + 55, 25, 3);
      }

      ctx.fillStyle = "#221926";
      ctx.fillRect(x + 50, y + 98, 29, 56);

      ctx.fillStyle = "#a88746";
      ctx.beginPath();
      ctx.arc(x + 72, y + 126, 3, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = ["#b08e42", "#9e353f", "#4d9184"][k % 3];
        ctx.beginPath();
        ctx.arc(x + 12 + k * 25, y + 10, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBackgroundTrees();
    drawSnowGround();
  }

  // 2라운드 배경
  function drawFireEscapeBackground() {
    const gradient = ctx.createLinearGradient(0, 0, W, 0);
    gradient.addColorStop(0, "#8e4d49");
    gradient.addColorStop(0.5, "#a95d54");
    gradient.addColorStop(1, "#754047");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    const offset = (climbCameraOffset * 0.8) % 92;

    for (let row = -1; row < 16; row++) {
      const y = row * 38 + offset;

      ctx.strokeStyle = "rgba(65,35,42,0.42)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();

      const shift = row % 2 ? 46 : 0;

      for (let col = -1; col < 12; col++) {
        const x = col * 92 + shift;

        ctx.strokeStyle = "rgba(65,35,42,0.35)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 38);
        ctx.stroke();

        ctx.fillStyle = "rgba(255,205,170,0.07)";
        ctx.fillRect(x + 4, y + 4, 80, 3);
      }
    }

    for (let i = 0; i < 6; i++) {
      const x = i * 185 + 20;

      for (let row = 0; row < 3; row++) {
        const y = ((row * 170 + climbCameraOffset * 0.5) % 650) - 80;

        ctx.fillStyle = "#382f3c";
        ctx.fillRect(x - 5, y - 5, 75, 91);

        ctx.fillStyle = "#f3c978";
        ctx.fillRect(x, y, 65, 81);

        ctx.fillStyle = "#fff0bd";
        ctx.fillRect(x + 5, y + 5, 55, 71);

        ctx.fillStyle = "#5a4850";
        ctx.fillRect(x + 30, y + 5, 5, 71);
        ctx.fillRect(x + 5, y + 39, 55, 5);
      }
    }

    ctx.fillStyle = "#3d3b42";
    ctx.fillRect(38, 0, 9, H);
    ctx.fillRect(50, 0, 4, H);
    ctx.fillRect(895, 0, 8, H);

    ctx.fillStyle = "#77727a";
    ctx.fillRect(39, 0, 3, H);
    ctx.fillRect(896, 0, 3, H);

    drawFireEscapePlatforms();

    ctx.fillStyle = "#343b4b";
    ctx.fillRect(0, H - 12, W, 12);
  }

  function drawFireEscapePlatforms() {
    for (const p of platforms) {
      const x = p.x;
      const y = p.y;

      ctx.fillStyle = "#292d36";
      ctx.fillRect(x + 12, y + 15, 8, 38);
      ctx.fillRect(x + p.w - 20, y + 15, 8, 38);

      ctx.fillStyle = "#424750";
      ctx.fillRect(x, y, p.w, 18);

      ctx.fillStyle = "#929ba5";
      ctx.fillRect(x, y, p.w, 4);

      ctx.strokeStyle = "#252a33";
      ctx.lineWidth = 2;

      for (let gx = x + 8; gx < x + p.w; gx += 17) {
        ctx.beginPath();
        ctx.moveTo(gx, y + 5);
        ctx.lineTo(gx, y + 16);
        ctx.stroke();
      }

      ctx.fillStyle = "#20252d";
      ctx.fillRect(x, y + 17, p.w, 5);

      ctx.fillStyle = "#292d36";
      ctx.fillRect(x + 8, y - 58, 6, 58);
      ctx.fillRect(x + p.w - 14, y - 58, 6, 58);

      ctx.fillStyle = "#414750";
      ctx.fillRect(x + 8, y - 58, p.w - 16, 6);
      ctx.fillRect(x + 8, y - 33, p.w - 16, 4);

      ctx.fillStyle = "#858b91";
      ctx.fillRect(x + 8, y - 58, p.w - 16, 2);
    }

    if (climbProgress > ROOF_DISTANCE - 380) {
      ctx.fillStyle = "#e9f6ff";
      ctx.fillRect(0, 15, W, 18);

      ctx.fillStyle = "#4b5b70";
      ctx.fillRect(0, 33, W, 8);

      ctx.fillStyle = "#fff4c6";
      ctx.font = "bold 24px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ROOFTOP", W / 2, 75);
    }
  }

  // 3라운드: 어두운 배경과 구름
  function drawSkyBackground() {
    drawSky();

    const upperSpan = W + 240;
    for (let i = 0; i < 6; i++) {
      const baseX = i * 190;
      const x = ((baseX - worldOffset * 0.22) % upperSpan + upperSpan) % upperSpan - 120;
      drawCloud(x, 125 + (i % 3) * 78, 1.05);
    }

    const lowerSpan = W + 220;
    for (let i = 0; i < 5; i++) {
      const baseX = i * 225 + 80;
      const x = ((baseX - worldOffset * 0.42) % lowerSpan + lowerSpan) % lowerSpan - 110;
      drawCloud(x, 325 + (i % 2) * 48, 0.82);
    }

    drawSnowGround();
  }

  function drawCloud(x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#1a2436";
    ctx.fillRect(0, 18, 110, 25);
    ctx.fillRect(18, 3, 34, 30);
    ctx.fillRect(48, 0, 38, 35);
    ctx.fillRect(75, 13, 25, 25);

    ctx.fillStyle = "#26344d";
    ctx.fillRect(9, 20, 90, 14);
    ctx.fillRect(24, 8, 23, 16);
    ctx.fillRect(54, 6, 25, 18);

    ctx.restore();
  }

  function drawBackground() {
    if (round === 0) drawVillageBackground();
    else if (round === 1) drawFireEscapeBackground();
    else drawSkyBackground();
  }

  // 1라운드 장애물
  function drawTree(o) {
    const x = o.x, y = o.y;

    ctx.save();

    ctx.fillStyle = "#69432f";
    ctx.fillRect(x + 35, y + 96, 16, 34);

    const tiers = [
      [[43, 0], [5, 68], [81, 68]],
      [[43, 34], [-2, 104], [88, 104]],
      [[43, 70], [-8, 128], [94, 128]]
    ];

    tiers.forEach((points, index) => {
      ctx.fillStyle = ["#0f5b43", "#0c503c", "#0a4436"][index];
      ctx.beginPath();
      ctx.moveTo(x + points[0][0], y + points[0][1]);
      ctx.lineTo(x + points[1][0], y + points[1][1]);
      ctx.lineTo(x + points[2][0], y + points[2][1]);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(4,35,29,0.55)";
      ctx.lineWidth = 3;
      ctx.stroke();
    });

    ctx.strokeStyle = "#f4d58a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + 17, y + 48);
    ctx.quadraticCurveTo(x + 66, y + 61, x + 19, y + 78);
    ctx.quadraticCurveTo(x + 5, y + 91, x + 68, y + 99);
    ctx.quadraticCurveTo(x + 86, y + 111, x + 18, y + 119);
    ctx.stroke();

    const bulbs = [
      [29, 53, "#ff5d63"], [51, 62, "#ffd76a"],
      [38, 78, "#75d9ef"], [18, 88, "#ff6c83"],
      [45, 98, "#ffe08a"], [67, 107, "#77dca5"],
      [35, 116, "#ffbd5d"]
    ];

    const pulse = 0.82 + Math.sin(performance.now() / 260 + o.phase) * 0.16;

    bulbs.forEach(([bx, by, color]) => {
      ctx.globalAlpha = pulse;
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + bx, y + by, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawOrnament(o) {
    const x = o.x + 32;
    const y = o.y + 36;

    ctx.save();
    ctx.shadowColor = "#ffcf78";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#d7b66c";
    ctx.fillRect(x - 7, y - 34, 14, 12);

    ctx.fillStyle = "#b82e49";
    ctx.beginPath();
    ctx.arc(x, y, 27, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#f6d58d";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.48)";
    ctx.beginPath();
    ctx.ellipse(x - 9, y - 9, 7, 12, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawStocking(o) {
    const x = o.x, y = o.y;

    ctx.save();

    ctx.strokeStyle = "#e7d5ad";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 27, y - 13);
    ctx.lineTo(x + 27, y + 3);
    ctx.stroke();

    ctx.strokeStyle = "#fff1d4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + 27, y - 14, 7, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = "#bd304b";
    ctx.beginPath();
    ctx.moveTo(x + 11, y + 3);
    ctx.lineTo(x + 43, y + 3);
    ctx.lineTo(x + 43, y + 35);
    ctx.quadraticCurveTo(x + 43, y + 51, x + 28, y + 53);
    ctx.lineTo(x + 8, y + 53);
    ctx.quadraticCurveTo(x - 2, y + 50, x + 5, y + 40);
    ctx.lineTo(x + 16, y + 29);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f5f1df";
    ctx.fillRect(x + 9, y, 36, 12);

    ctx.fillStyle = "#2e8b69";
    ctx.fillRect(x + 10, y + 13, 32, 5);

    ctx.fillStyle = "#f5d77c";
    ctx.beginPath();
    ctx.arc(x + 25, y + 29, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 2라운드 밝은 진저브레드 쿠키
  function drawGingerbread(o) {
    const x = o.x, y = o.y;
    const bob = Math.sin(o.phase * 1.4) * 2;

    ctx.save();
    ctx.translate(0, bob);

    ctx.fillStyle = "#dc9256";
    ctx.beginPath();
    ctx.arc(x + 24, y + 13, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(x + 10, y + 24, 28, 25, 8);
    ctx.fill();

    ctx.strokeStyle = "#dc9256";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 29);
    ctx.lineTo(x + 3, y + 40);
    ctx.moveTo(x + 36, y + 29);
    ctx.lineTo(x + 45, y + 40);
    ctx.moveTo(x + 17, y + 46);
    ctx.lineTo(x + 11, y + 56);
    ctx.moveTo(x + 31, y + 46);
    ctx.lineTo(x + 37, y + 56);
    ctx.stroke();

    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(x + 19, y + 12, 2.3, 0, Math.PI * 2);
    ctx.arc(x + 29, y + 12, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff8eb";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x + 24, y + 17, 5, 0.1, Math.PI - 0.1);
    ctx.stroke();

    ctx.fillStyle = "#67e0d2";
    ctx.fillRect(x + 13, y + 29, 22, 4.5);

    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(x + 24, y + 39, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSnowball(o) {
    ctx.fillStyle = "#a9c8e9";
    ctx.beginPath();
    ctx.arc(o.x + 41, o.y + 39, 35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#edf7ff";
    ctx.beginPath();
    ctx.arc(o.x + 30, o.y + 26, 25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(o.x + 22, o.y + 18, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMiniSnowman(o) {
    const x = o.x, y = o.y;
    const bob = Math.sin(o.phase * 1.4) * 1.5;

    ctx.save();

    ctx.fillStyle = "#6987a8";
    ctx.beginPath();
    ctx.ellipse(x + 38, y + 62 + bob, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e8f4fc";
    ctx.beginPath();
    ctx.arc(x + 38, y + 32 + bob, 19, 0, Math.PI * 2);
    ctx.fill();

    // 작은 눈사람 눈 흰자 + 눈동자
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x + 33, y + 29 + bob, 4.2, 0, Math.PI * 2);
    ctx.arc(x + 45, y + 29 + bob, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#182232";
    ctx.beginPath();
    ctx.arc(x + 33.5, y + 29.5 + bob, 2.1, 0, Math.PI * 2);
    ctx.arc(x + 45.5, y + 29.5 + bob, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#d96b38";
    ctx.beginPath();
    ctx.moveTo(x + 38, y + 33 + bob);
    ctx.lineTo(x + 51, y + 37 + bob);
    ctx.lineTo(x + 38, y + 40 + bob);
    ctx.closePath();
    ctx.fill();

    // 작은 눈사람 전용 기습 고드름 연출
    if (o.spikeHeight > 1) {
      const h = o.spikeHeight;
      const sx = x + 38;
      const baseY = y + 15 + bob;
      const tipY = baseY - h;

      ctx.globalAlpha = Math.min(1, h / 24);
      ctx.fillStyle = "#3c9ac7";
      ctx.strokeStyle = "#dff7ff";
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(sx - 19, baseY);
      ctx.lineTo(sx - 3, tipY);
      ctx.lineTo(sx + 17, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // 2층 평지 위 눈 장애물 렌더 (루돌프 뒤에 배치)
  function drawDeckObstacle(o) {
    const d = o.deckObstacle;
    if (!d) return;
    const x = getDeckObstacleWorldX(o, o.x);
    const y = d.y;

    ctx.save();
    ctx.fillStyle = "#9ec4e8";
    ctx.beginPath();
    ctx.arc(x + d.w * 0.54, y + d.h * 0.56, d.w * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#edf7ff";
    ctx.beginPath();
    ctx.arc(x + d.w * 0.4, y + d.h * 0.4, d.w * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3라운드 넓어진 2층 평지 + 단일 루돌프(작은 눈사람 스타일 눈, 2층 눈 장애물은 루돌프 뒤)
  function drawUpperDeckAndReindeer(o) {
    const startX = o.x;
    const rampUpEnd = startX + o.rampUpW;
    const deckEnd = rampUpEnd + o.deckW;
    const endX = deckEnd + o.rampDownW;

    ctx.save();

    ctx.fillStyle = "#5c7a9c";
    ctx.beginPath();
    ctx.moveTo(startX, GROUND);
    ctx.lineTo(rampUpEnd, UPPER_DECK_Y);
    ctx.lineTo(deckEnd, UPPER_DECK_Y);
    ctx.lineTo(endX, GROUND);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#e6f4ff";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(startX, GROUND);
    ctx.lineTo(rampUpEnd, UPPER_DECK_Y);
    ctx.lineTo(deckEnd, UPPER_DECK_Y);
    ctx.lineTo(endX, GROUND);
    ctx.stroke();

    ctx.strokeStyle = "#9bc5e8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rampUpEnd + 6, UPPER_DECK_Y + 9);
    ctx.lineTo(deckEnd - 6, UPPER_DECK_Y + 9);
    ctx.stroke();

    ctx.restore();

    drawDeckObstacle(o);

    // 단일 루돌프 1마리만 렌더
    const pos = getReindeerPosAt(o, o.x, o.phase);
    const rx = pos.x;
    const ry = pos.y;
    const legSwing = Math.sin(o.phase * 2.5) * 7;

    ctx.save();
    ctx.translate(rx, ry);

    // 뒷다리 및 앞다리
    ctx.strokeStyle = "#4d2b1e";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(78, 42); ctx.lineTo(96, 50 + legSwing * 0.45);
    ctx.moveTo(52, 42); ctx.lineTo(64, 54 - legSwing * 0.45);
    ctx.moveTo(28, 39); ctx.lineTo(12, 46 + legSwing * 0.5);
    ctx.stroke();

    // 몸통
    ctx.fillStyle = "#8f5332";
    ctx.beginPath();
    ctx.ellipse(62, 36, 40, 19, 0.04, 0, Math.PI * 2);
    ctx.fill();

    // 배 부분
    ctx.fillStyle = "#d9b489";
    ctx.beginPath();
    ctx.ellipse(72, 39, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 머리 (왼쪽 방향)
    ctx.fillStyle = "#7d452a";
    ctx.beginPath();
    ctx.ellipse(27, 25, 17, 18, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // 주둥이
    ctx.fillStyle = "#d6b892";
    ctx.beginPath();
    ctx.ellipse(15, 34, 13, 8, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 루돌프 눈 (검은 점)
    ctx.fillStyle = "#182232";
    ctx.beginPath();
    ctx.arc(21, 21, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 빨간 코
    ctx.fillStyle = "#ff2938";
    ctx.shadowColor = "#ff2938";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(3, 32, 7, 0, Math.PI * 2);
    ctx.fill();

    // 뿔
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#d9c4a3";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(30, 13); ctx.lineTo(35, 1); ctx.lineTo(44, -4);
    ctx.moveTo(34, 5); ctx.lineTo(24, -4);
    ctx.stroke();

    ctx.restore();
  }

  // 큼직한 3라운드 얼음 성벽 (2단 점프 돌파용)
  function drawIceWall(o) {
    const x = o.x, y = o.y;

    ctx.save();

    ctx.shadowColor = "#58c7f2";
    ctx.shadowBlur = 18;

    const g = ctx.createLinearGradient(x, y, x + o.w, y + o.h);
    g.addColorStop(0, "#cdeeff");
    g.addColorStop(0.45, "#4da6d4");
    g.addColorStop(1, "#1e4b73");

    ctx.fillStyle = g;
    ctx.strokeStyle = "#dff7ff";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(x + 4, y + o.h);
    ctx.lineTo(x + 8, y + 54);
    ctx.lineTo(x + 34, y + 18);
    ctx.lineTo(x + 62, y + 46);
    ctx.lineTo(x + 84, y + 6);
    ctx.lineTo(x + 112, y + 40);
    ctx.lineTo(x + 136, y + 22);
    ctx.lineTo(x + o.w - 4, y + 62);
    ctx.lineTo(x + o.w - 4, y + o.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(235, 252, 255, 0.72)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 34, y + 18);
    ctx.lineTo(x + 46, y + 105);
    ctx.moveTo(x + 84, y + 6);
    ctx.lineTo(x + 76, y + 120);
    ctx.moveTo(x + 136, y + 22);
    ctx.lineTo(x + 118, y + 108);
    ctx.stroke();

    ctx.restore();
  }

  function drawObstacle(o) {
    if (o.type === "tree") drawTree(o);
    else if (o.type === "ornament") drawOrnament(o);
    else if (o.type === "stocking") drawStocking(o);
    else if (o.type === "gingerbread") drawGingerbread(o);
    else if (o.type === "snowball") drawSnowball(o);
    else if (o.type === "miniSnowman") drawMiniSnowman(o);
    else if (o.type === "reindeer") drawUpperDeckAndReindeer(o);
    else if (o.type === "iceWall") drawIceWall(o);
  }

  // 각 장애물 이미지를 오프스크린 캔버스에 생성
  function buildObstacleGuideImages() {
    const allTypes = ["tree", "ornament", "stocking", "gingerbread", "miniSnowman", "snowball", "reindeer", "iceWall"];

    for (const type of allTypes) {
      const offscreen = document.createElement("canvas");
      offscreen.width = 140;
      offscreen.height = 92;
      const p = offscreen.getContext("2d");

      p.save();

      if (type === "tree") {
        p.translate(27, 4);
        p.scale(0.64, 0.64);
        p.fillStyle = "#69432f";
        p.fillRect(35, 96, 16, 34);
        [[43, 0, 5, 68, 81, 68, "#0f5b43"], [43, 34, -2, 104, 88, 104, "#0c503c"], [43, 70, -8, 128, 94, 128, "#0a4436"]].forEach(([x1, y1, x2, y2, x3, y3, col]) => {
          p.fillStyle = col;
          p.beginPath();
          p.moveTo(x1, y1); p.lineTo(x2, y2); p.lineTo(x3, y3);
          p.closePath(); p.fill();
        });
      } else if (type === "ornament") {
        p.translate(38, 12);
        p.scale(0.95, 0.95);
        p.fillStyle = "#d7b66c";
        p.fillRect(25, 2, 14, 12);
        p.fillStyle = "#b82e49";
        p.beginPath(); p.arc(32, 36, 27, 0, Math.PI * 2); p.fill();
        p.strokeStyle = "#f6d58d"; p.lineWidth = 3; p.stroke();
      } else if (type === "stocking") {
        p.translate(45, 16);
        p.scale(0.95, 0.95);
        p.fillStyle = "#bd304b";
        p.beginPath();
        p.moveTo(11, 3); p.lineTo(43, 3); p.lineTo(43, 35);
        p.quadraticCurveTo(43, 51, 28, 53); p.lineTo(8, 53);
        p.quadraticCurveTo(-2, 50, 5, 40); p.lineTo(16, 29); p.closePath(); p.fill();
        p.fillStyle = "#f5f1df"; p.fillRect(9, 0, 36, 12);
      } else if (type === "gingerbread") {
        p.translate(46, 16);
        p.scale(1.0, 1.0);
        p.fillStyle = "#dc9256";
        p.beginPath(); p.arc(24, 13, 13, 0, Math.PI * 2); p.fill();
        p.beginPath(); p.roundRect(10, 24, 28, 25, 8); p.fill();
        p.strokeStyle = "#dc9256"; p.lineWidth = 8; p.lineCap = "round";
        p.beginPath();
        p.moveTo(12, 29); p.lineTo(3, 40);
        p.moveTo(36, 29); p.lineTo(45, 40);
        p.moveTo(17, 46); p.lineTo(11, 56);
        p.moveTo(31, 46); p.lineTo(37, 56);
        p.stroke();
        p.fillStyle = "#67e0d2"; p.fillRect(13, 29, 22, 4.5);
      } else if (type === "miniSnowman") {
        p.translate(38, 14);
        p.scale(0.82, 0.82);
        p.fillStyle = "#6987a8";
        p.beginPath(); p.ellipse(38, 62, 26, 20, 0, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#e8f4fc";
        p.beginPath(); p.arc(38, 32, 19, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#ffffff";
        p.beginPath(); p.arc(33, 29, 4.2, 0, Math.PI * 2); p.arc(45, 29, 4.2, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#182232";
        p.beginPath(); p.arc(33.5, 29.5, 2.1, 0, Math.PI * 2); p.arc(45.5, 29.5, 2.1, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#d96b38";
        p.beginPath(); p.moveTo(38, 33); p.lineTo(51, 37); p.lineTo(38, 40); p.closePath(); p.fill();
      } else if (type === "snowball") {
        p.translate(36, 14);
        p.scale(0.78, 0.78);
        p.fillStyle = "#a9c8e9";
        p.beginPath(); p.arc(41, 39, 35, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#edf7ff";
        p.beginPath(); p.arc(30, 26, 25, 0, Math.PI * 2); p.fill();
      } else if (type === "reindeer") {
        p.fillStyle = "#5c7a9c";
        p.beginPath();
        p.moveTo(6, 84); p.lineTo(24, 64); p.lineTo(116, 64); p.lineTo(134, 84);
        p.closePath(); p.fill();
        p.strokeStyle = "#e6f4ff"; p.lineWidth = 3;
        p.beginPath();
        p.moveTo(6, 84); p.lineTo(24, 64); p.lineTo(116, 64); p.lineTo(134, 84);
        p.stroke();

        p.save();
        p.translate(34, 10);
        p.scale(0.38, 0.38);
        p.strokeStyle = "#4d2b1e"; p.lineWidth = 7; p.lineCap = "round";
        p.beginPath();
        p.moveTo(78, 42); p.lineTo(96, 50);
        p.moveTo(28, 39); p.lineTo(12, 46);
        p.stroke();
        p.fillStyle = "#8f5332"; p.beginPath(); p.ellipse(62, 36, 40, 19, 0.04, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#7d452a"; p.beginPath(); p.ellipse(27, 25, 17, 18, 0.25, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#182232"; p.beginPath(); p.arc(21, 21, 3.2, 0, Math.PI * 2); p.fill();
        p.fillStyle = "#ff2938"; p.beginPath(); p.arc(3, 32, 7, 0, Math.PI * 2); p.fill();
        p.strokeStyle = "#d9c4a3"; p.lineWidth = 4;
        p.beginPath();
        p.moveTo(30, 13); p.lineTo(35, 1); p.lineTo(44, -4);
        p.moveTo(34, 5); p.lineTo(24, -4);
        p.stroke();
        p.restore();
      } else if (type === "iceWall") {
        p.translate(30, 8);
        p.scale(0.52, 0.48);
        const g = p.createLinearGradient(0, 0, 148, 172);
        g.addColorStop(0, "#cdeeff"); g.addColorStop(0.45, "#4da6d4"); g.addColorStop(1, "#1e4b73");
        p.fillStyle = g; p.strokeStyle = "#dff7ff"; p.lineWidth = 4;
        p.beginPath();
        p.moveTo(4, 172); p.lineTo(8, 54); p.lineTo(34, 18); p.lineTo(62, 46);
        p.lineTo(84, 6); p.lineTo(112, 40); p.lineTo(136, 22); p.lineTo(144, 62); p.lineTo(144, 172);
        p.closePath(); p.fill(); p.stroke();
      }

      p.restore();
      obstacleGuideCanvases[type] = offscreen;
    }
  }

  // 위협적인 분위기의 거대 얼음 보스(FROST KING) - 빙하 청백색 눈
  function drawGiantSnowman() {
    if (!boss.active || boss.defeated) return;

    const x = boss.x, y = boss.y;
    const pulse = 0.65 + Math.sin(performance.now() / 190) * 0.2;

    ctx.save();
    ctx.translate(x, y);

    const aura = ctx.createRadialGradient(0, 50, 20, 0, 50, 205);
    aura.addColorStop(0, `rgba(125, 205, 245, ${pulse * 0.28})`);
    aura.addColorStop(0.55, `rgba(48, 92, 148, ${pulse * 0.26})`);
    aura.addColorStop(1, "rgba(10, 16, 32, 0)");

    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 60, 205, 200, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyGrad = ctx.createLinearGradient(-90, 25, 95, 195);
    bodyGrad.addColorStop(0, "#7b9bb8");
    bodyGrad.addColorStop(0.45, "#344e6e");
    bodyGrad.addColorStop(1, "#142036");

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#8ab4d6";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(-58, 36);
    ctx.lineTo(-92, 68);
    ctx.lineTo(-100, 118);
    ctx.lineTo(-76, 168);
    ctx.lineTo(-36, 192);
    ctx.lineTo(36, 192);
    ctx.lineTo(76, 168);
    ctx.lineTo(100, 118);
    ctx.lineTo(92, 68);
    ctx.lineTo(58, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(180, 218, 245, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-12, 58);
    ctx.lineTo(-34, 126);
    ctx.lineTo(-20, 188);
    ctx.moveTo(16, 58);
    ctx.lineTo(38, 122);
    ctx.lineTo(24, 188);
    ctx.stroke();

    ctx.fillStyle = "#243854";
    ctx.strokeStyle = "#94bddc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-76, 86);
    ctx.lineTo(-124, 68);
    ctx.lineTo(-144, 24);
    ctx.lineTo(-114, 52);
    ctx.lineTo(-82, 106);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(76, 86);
    ctx.lineTo(124, 68);
    ctx.lineTo(144, 24);
    ctx.lineTo(114, 52);
    ctx.lineTo(82, 106);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const headGrad = ctx.createLinearGradient(-52, -68, 52, 48);
    headGrad.addColorStop(0, "#8aaac7");
    headGrad.addColorStop(0.55, "#385273");
    headGrad.addColorStop(1, "#16233b");

    ctx.fillStyle = headGrad;
    ctx.strokeStyle = "#9ac3e3";
    ctx.lineWidth = 3.5;

    ctx.beginPath();
    ctx.moveTo(-44, -34);
    ctx.lineTo(-34, -56);
    ctx.lineTo(0, -68);
    ctx.lineTo(34, -56);
    ctx.lineTo(44, -34);
    ctx.lineTo(48, 16);
    ctx.lineTo(24, 48);
    ctx.lineTo(-24, 48);
    ctx.lineTo(-48, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2b4769";
    ctx.strokeStyle = "#b8def7";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-46, -42);
    ctx.lineTo(-50, -94);
    ctx.lineTo(-22, -62);
    ctx.lineTo(0, -118);
    ctx.lineTo(22, -62);
    ctx.lineTo(50, -94);
    ctx.lineTo(46, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#0b111e";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-42, -22);
    ctx.lineTo(-14, -8);
    ctx.moveTo(42, -22);
    ctx.lineTo(14, -8);
    ctx.stroke();

    ctx.shadowColor = "#7ce0ff";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#a8ecff";
    ctx.beginPath();
    ctx.ellipse(-22, 0, 10, 6.5, 0.14, 0, Math.PI * 2);
    ctx.ellipse(22, 0, 10, 6.5, -0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f2fbff";
    ctx.beginPath();
    ctx.arc(-22, 0, 2.8, 0, Math.PI * 2);
    ctx.arc(22, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#4d7aa3";
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 2);
    ctx.lineTo(6, 12);
    ctx.lineTo(14, 17);
    ctx.lineTo(0, 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#090e1a";
    ctx.beginPath();
    ctx.moveTo(-28, 31);
    ctx.lineTo(-14, 27);
    ctx.lineTo(-4, 34);
    ctx.lineTo(7, 26);
    ctx.lineTo(18, 33);
    ctx.lineTo(29, 29);
    ctx.lineTo(22, 46);
    ctx.lineTo(-22, 46);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 21px sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#0c1524";
    ctx.strokeText("FROST KING", x, y - 134);
    ctx.fillStyle = "#bfeaff";
    ctx.fillText("FROST KING", x, y - 134);
  }

  function drawIceWarning() {
    if (!boss.active || boss.phase !== "warning") return;

    const originX = boss.x - 118;
    const originY = boss.y + 88;
    const pulse = 0.5 + Math.sin(performance.now() / 70) * 0.25;

    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(145, 224, 255, ${pulse})`;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(boss.aimX, boss.aimY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(120, 214, 255, ${pulse})`;
    ctx.beginPath();
    ctx.arc(boss.aimX, boss.aimY, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#e8f9ff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#0b1526";
    ctx.strokeText("위험 조준! 즉시 회피하세요", boss.aimX, boss.aimY - 28);
    ctx.fillStyle = "#d4f3ff";
    ctx.fillText("위험 조준! 즉시 회피하세요", boss.aimX, boss.aimY - 28);

    ctx.restore();
  }

  function drawIceAttack() {
    if (!boss.projectile) return;

    const shot = boss.projectile;

    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(shot.rotation);

    ctx.shadowColor = "#68dcff";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#9ad8f5";
    ctx.strokeStyle = "#e6f9ff";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(2, -16);
    ctx.lineTo(-20, -9);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-20, 9);
    ctx.lineTo(2, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // 눈보라
  function drawBossBlizzard() {
    if (!boss.active || !boss.blizzard) return;

    const pulse = 0.78 + Math.sin(performance.now() / 180) * 0.08;

    ctx.save();

    const fog = ctx.createLinearGradient(0, 0, W, H);
    fog.addColorStop(0, `rgba(145,180,210,${0.46 * pulse})`);
    fog.addColorStop(0.45, `rgba(185,212,232,${0.62 * pulse})`);
    fog.addColorStop(1, `rgba(120,155,188,${0.52 * pulse})`);

    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;

    const time = performance.now() * 0.9;

    for (let i = 0; i < 95; i++) {
      const x = (i * 127 + time * (0.45 + (i % 4) * 0.12)) % (W + 160) - 80;
      const y = (i * 67 + time * (0.25 + (i % 5) * 0.1)) % (H + 100) - 50;
      const length = 35 + (i % 4) * 13;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - length, y + length * 0.32);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 아이템
  function drawItem(item) {
    const x = item.x;
    const y = item.y + Math.sin(item.phase) * 5;

    if (item.type === "heart") {
      ctx.fillStyle = "#ef4e68";
      ctx.font = "42px sans-serif";
      ctx.fillText("♥", x, y + 37);
    } else if (item.type === "shield") {
      ctx.fillStyle = "#76dcff";
      ctx.beginPath();
      ctx.moveTo(x + 21, y);
      ctx.lineTo(x + 39, y + 8);
      ctx.lineTo(x + 35, y + 29);
      ctx.lineTo(x + 21, y + 42);
      ctx.lineTo(x + 7, y + 29);
      ctx.lineTo(x + 3, y + 8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = "#ffe16e";
      ctx.font = "43px sans-serif";
      ctx.fillText("★", x, y + 39);
    }
  }

  function drawPlayer() {
    const x = player.x, y = player.y;

    if (player.invincible > 0 && Math.floor(performance.now() / 90) % 2 === 0) {
      return;
    }

    ctx.save();

    if (player.crouching) {
      ctx.translate(x, y + player.h);
      ctx.scale(1.12, 0.58);
      ctx.translate(-x, -(y + player.h));
    }

    const shadowY = round === 1 && !player.onGround ? H - 14 : player.floorY + 4;
    ctx.fillStyle = "#18243888";
    ctx.beginPath();
    ctx.ellipse(x + 35, shadowY, 38, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#4d1f2d";
    ctx.fillRect(x + 3, y + 8, 64, 68);

    ctx.fillStyle = "#e84a4a";
    ctx.fillRect(x + 7, y + 12, 56, 60);

    ctx.fillStyle = "#ff7a63";
    ctx.fillRect(x + 7, y + 12, 56, 12);

    ctx.fillStyle = "#ffdf7d";
    ctx.fillRect(x + 31, y + 12, 10, 60);
    ctx.fillRect(x + 7, y + 34, 56, 8);

    ctx.fillStyle = "#fff0b3";
    ctx.fillRect(x + 17, y + 2, 18, 12);
    ctx.fillRect(x + 40, y + 2, 18, 12);

    ctx.fillStyle = "#f2b857";
    ctx.fillRect(x + 33, y + 5, 10, 10);

    ctx.fillStyle = "#29283f";
    ctx.fillRect(x + 19, y + 44, 5, 7);
    ctx.fillRect(x + 46, y + 44, 5, 7);

    ctx.fillStyle = "#ffaaa0";
    ctx.fillRect(x + 13, y + 54, 9, 5);
    ctx.fillRect(x + 49, y + 54, 9, 5);

    ctx.fillStyle = "#752d3b";
    ctx.fillRect(x + 29, y + 57, 13, 4);

    ctx.fillStyle = "#623a35";
    ctx.fillRect(x + 10, y + 72, 17, 9);
    ctx.fillRect(x + 45, y + 72, 17, 9);

    ctx.strokeStyle = "rgba(255, 248, 224, 0.72)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 7, y + 12, 56, 60);

    if (player.shield > 0) {
      ctx.strokeStyle = "#8ce8ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x + 35, y + 43, 45, 51, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 흰 눈
  function drawSnow() {
    ctx.fillStyle = "#ffffff";

    for (const flake of snow) {
      ctx.globalAlpha = 0.65 + flake.size * 0.1;
      ctx.fillRect(flake.x, flake.y, flake.size, flake.size);
    }

    ctx.globalAlpha = 1;
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }

    ctx.globalAlpha = 1;
  }

  function drawHudText() {
    ctx.save();
    ctx.font = "bold 17px sans-serif";
    ctx.textAlign = "right";

    if (player.shield > 0) {
      ctx.fillStyle = "#8ce8ff";
      ctx.fillText(`보호막 ${player.shield.toFixed(1)}초`, W - 20, 32);
    } else {
      ctx.fillStyle = "#dce9f7";
      ctx.fillText("♥ 생명 · 보호막 아이템을 챙기세요", W - 20, 32);
    }

    if (round === 1) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("점프해서 움직이는 발판을 밟고 지붕까지 올라가세요!", 20, 32);

      const progress = Math.min(1, climbProgress / ROOF_DISTANCE);

      ctx.fillStyle = "rgba(10,25,45,0.65)";
      ctx.fillRect(20, 45, 220, 13);

      ctx.fillStyle = "#f5d77c";
      ctx.fillRect(20, 45, 220 * progress, 13);

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(20, 45, 220, 13);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("ROOFTOP", 20, 75);

      ctx.font = "bold 13px sans-serif";
      ctx.fillStyle = "#ffe8a3";
      ctx.fillText(roundHudNotes[round], 20, 96);
    } else {
      ctx.textAlign = "left";
      ctx.font = "bold 13px sans-serif";
      ctx.fillStyle = "rgba(245, 250, 255, 0.9)";
      ctx.fillText(roundHudNotes[round], 20, 30);
    }

    if (round === 2 && boss.blizzard) {
      ctx.textAlign = "center";
      ctx.font = "bold 25px sans-serif";
      ctx.fillStyle = "#d4f3ff";
      ctx.strokeStyle = "#0b1526";
      ctx.lineWidth = 4;
      ctx.strokeText("얼음 폭풍이 몰아친다!", W / 2, 85);
      ctx.fillText("얼음 폭풍이 몰아친다!", W / 2, 85);
    }

    ctx.restore();
  }

  // 엔딩 캐릭터
  function drawGiftCharacter(x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#b52e43";
    ctx.fillRect(0, 0, 75, 68);

    ctx.fillStyle = "#e64c4c";
    ctx.fillRect(5, 5, 65, 58);

    ctx.fillStyle = "#ffd36d";
    ctx.fillRect(31, 5, 13, 58);
    ctx.fillRect(5, 25, 65, 11);

    ctx.fillStyle = "#ffe59b";
    ctx.fillRect(18, -8, 15, 13);
    ctx.fillRect(45, -8, 15, 13);

    ctx.restore();
  }

  function drawSantaCharacter(x, y) {
    ctx.save();

    ctx.fillStyle = "#49333a";
    ctx.fillRect(x + 24, y + 139, 34, 24);
    ctx.fillRect(x + 77, y + 139, 34, 24);

    ctx.fillStyle = "#f7f2e8";
    ctx.fillRect(x + 20, y + 153, 43, 9);
    ctx.fillRect(x + 73, y + 153, 43, 9);

    ctx.fillStyle = "#a9273d";
    ctx.beginPath();
    ctx.roundRect(x + 12, y + 69, 112, 82, 18);
    ctx.fill();

    ctx.fillStyle = "#d83b4b";
    ctx.beginPath();
    ctx.roundRect(x + 20, y + 75, 96, 67, 14);
    ctx.fill();

    ctx.fillStyle = "#fff5e8";
    ctx.fillRect(x + 62, y + 79, 13, 59);
    ctx.fillRect(x + 20, y + 137, 96, 10);

    ctx.fillStyle = "#342b37";
    ctx.fillRect(x + 20, y + 119, 96, 10);

    ctx.fillStyle = "#f4d276";
    ctx.fillRect(x + 59, y + 115, 20, 18);

    ctx.fillStyle = "#efbd91";
    ctx.beginPath();
    ctx.arc(x + 68, y + 49, 39, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e7a77e";
    ctx.beginPath();
    ctx.arc(x + 28, y + 51, 8, 0, Math.PI * 2);
    ctx.arc(x + 108, y + 51, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.arc(x + 68, y + 72, 34, 0, Math.PI);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 35, y + 67);
    ctx.quadraticCurveTo(x + 26, y + 91, x + 48, y + 103);
    ctx.quadraticCurveTo(x + 65, y + 112, x + 68, y + 91);
    ctx.quadraticCurveTo(x + 78, y + 113, x + 95, y + 101);
    ctx.quadraticCurveTo(x + 111, y + 88, x + 101, y + 66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#3a2e3b";
    ctx.beginPath();
    ctx.arc(x + 54, y + 48, 4, 0, Math.PI * 2);
    ctx.arc(x + 82, y + 48, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e78d75";
    ctx.beginPath();
    ctx.arc(x + 68, y + 62, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#c52e45";
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 27);
    ctx.lineTo(x + 38, y - 14);
    ctx.quadraticCurveTo(x + 73, y - 31, x + 105, y + 25);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.roundRect(x + 21, y + 19, 94, 15, 7);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x + 105, y - 3, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEndingScene() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, "#10234a");
    gradient.addColorStop(0.62, "#426b98");
    gradient.addColorStop(1, "#a9cce6");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 52; i++) {
      const x = (i * 173 + 37) % W;
      const y = (i * 79 + 23) % 290;
      ctx.fillStyle = i % 4 === 0 ? "#ffe5a1" : "#ffffff";
      ctx.fillRect(x, y, i % 4 === 0 ? 4 : 2, i % 4 === 0 ? 4 : 2);
    }

    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath();
    ctx.arc(820, 83, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#eaf5ff";
    ctx.fillRect(0, 405, W, 135);

    ctx.fillStyle = "#c6def3";
    ctx.fillRect(0, 420, W, 8);

    drawPineTree(55, 286, 1.05);
    drawPineTree(865, 295, 0.95);

    ctx.save();

    ctx.fillStyle = "#8f263c";
    ctx.beginPath();
    ctx.moveTo(300, 354);
    ctx.lineTo(830, 354);
    ctx.lineTo(805, 405);
    ctx.lineTo(350, 405);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#d9ad58";
    ctx.fillRect(330, 365, 460, 7);

    ctx.strokeStyle = "#e6c66f";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(320, 403);
    ctx.quadraticCurveTo(560, 449, 815, 402);
    ctx.stroke();

    ctx.restore();

    const bob = Math.sin(endingTimer * 3) * 2;
    drawSantaCharacter(490, 215 + bob);

    const gifts = [
      { x: 325, y: 300, delay: 0.2, scale: 0.78 },
      { x: 386, y: 302, delay: 0.45, scale: 0.75 },
      { x: 655, y: 300, delay: 0.7, scale: 0.78 },
      { x: 716, y: 302, delay: 0.95, scale: 0.74 },
      { x: 352, y: 256, delay: 1.2, scale: 0.68 },
      { x: 682, y: 256, delay: 1.45, scale: 0.68 }
    ];

    gifts.forEach((gift, index) => {
      const progress = Math.min(1, Math.max(0, (endingTimer - gift.delay) / 0.58));
      const eased = 1 - Math.pow(1 - progress, 3);

      const startX = 970 + index * 18;
      const startY = 250 + index * 8;

      const targetX = gift.x;
      const targetY = gift.y;

      const x = startX + (targetX - startX) * eased;
      const y = startY + (targetY - startY) * eased - Math.sin(progress * Math.PI) * 35;

      drawGiftCharacter(x, y + bob, gift.scale);
    });

    ctx.fillStyle = "rgba(13,34,68,0.88)";
    ctx.beginPath();
    ctx.roundRect(235, 48, 490, 90, 18);
    ctx.fill();

    ctx.strokeStyle = "#f4d58c";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#fff5d8";
    ctx.textAlign = "center";
    ctx.font = "bold 28px sans-serif";

    ctx.fillText(
      endingTimer < 2.2 ? "선물 상자가 썰매에 올라탔다!" : "메리 크리스마스!",
      W / 2,
      103
    );

    ctx.fillStyle = "#fff0c5";
    ctx.font = "bold 17px sans-serif";
    ctx.fillText("MERRY CHRISTMAS!", W / 2, 505);
  }

  function drawGame() {
    ctx.save();

    if (screenShake > 0) {
      ctx.translate(random(-4, 4), random(-3, 3));
    }

    drawBackground();
    drawGiantSnowman();

    for (const item of items) drawItem(item);
    for (const obstacle of obstacles) drawObstacle(obstacle);

    drawPlayer();
    drawSnow();

    drawBossBlizzard();
    drawIceWarning();
    drawIceAttack();

    drawParticles();
    drawHudText();

    ctx.restore();

    if (flashTimer > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flashTimer * 2})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawTransitionGame() {
    const duration = transitionKind === "round" ? 1.35 : 1.35;
    const progress = Math.max(0, Math.min(1, 1 - transitionTimer / duration));

    ctx.save();
    ctx.globalAlpha = Math.max(0.45, 1 - progress * 0.25);
    drawGame();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    if (state === "menu") {
      drawVillageBackground();
      return;
    }

    if (state === "ending") {
      drawEndingScene();
      return;
    }

    if (state === "over") {
      if (!failed) drawEndingScene();
      else drawGame();
      return;
    }

    if (state === "transition") {
      drawTransitionGame();
      return;
    }

    drawGame();
  }

  // 키보드 조작
  document.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if (["arrowup", "arrowdown", " "].includes(key)) {
      event.preventDefault();
    }

    if (event.repeat) return;

    if (key === "r") {
      if (state === "menu" || state === "over") {
        startGame();
      }
      return;
    }

    if (state !== "playing") return;

    if (key === "arrowup" || key === "w" || key === " ") {
      jump();
    }

    if (key === "arrowdown" || key === "s") {
      if (round !== 1) {
        keys.down = true;
        crouch(true);
      }
    }
  });

  document.addEventListener("keyup", event => {
    const key = event.key.toLowerCase();

    if (key === "arrowdown" || key === "s") {
      keys.down = false;
      crouch(false);
    }
  });

  // 터치 조작
  canvas.addEventListener("pointerdown", event => {
    if (state !== "playing") return;

    const rect = canvas.getBoundingClientRect();
    const y = (event.clientY - rect.top) / rect.height;

    if (y > 0.72 && round !== 1) {
      keys.down = true;
      crouch(true);
    } else {
      jump();
    }
  });

  window.addEventListener("pointerup", () => {
    keys.down = false;
    crouch(false);
  });

  ui.start.addEventListener("click", startGame);
  ui.restart.addEventListener("click", startGame);
  ui.home.addEventListener("click", goHome);

  // 게임 루프
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;

    const dt = Math.min((timestamp - lastTime) / 1000, 0.033);
    lastTime = timestamp;

    update(dt);
    updateParticles(dt);
    render();

    requestAnimationFrame(loop);
  }

  buildObstacleGuideImages();
  initSnow();
  updateHud();
  requestAnimationFrame(loop);
})();