(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = 960, H = 540, GROUND = 455, TOTAL_TIME = 90;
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
    restart: $("restartButton")
  };

  let state = "menu";
  let lastTime = 0;
  let elapsed = 0;
  let score = 0;
  let lives = 3;
  let round = 0;
  let worldOffset = 0;

  let spawnTimer = 1.2;
  let itemTimer = 6;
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
    crouchH: 48,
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
    ["거대 눈사람이 나타났다!", "얼음 성벽과 눈보라를 피해 선물을 지켜!"]
  ];

  const roundObstacleGuides = [
    [
      { type: "tree", name: "트리", tip: "점프로 넘기" },
      { type: "ornament", name: "오너먼트", tip: "점프로 넘기" }
    ],
    [
      { type: "stocking", name: "양말", tip: "발판 위 점프" },
      { type: "gingerbread", name: "쿠키", tip: "발판 위 점프" }
    ],
    [
      { type: "miniSnowman", name: "가시 눈사람", tip: "점프로 넘기" },
      { type: "snowball", name: "눈덩이", tip: "점프로 넘기" },
      { type: "reindeer", name: "루돌프", tip: "위쪽 통과" },
      { type: "iceWall", name: "얼음 성벽", tip: "2단 점프 필수" }
    ]
  ];

  const roundHudNotes = [
    "장애물: 트리 · 오너먼트",
    "장애물: 양말 · 쿠키 (발판 위 점프)",
    "장애물: 가시 눈사람 · 눈덩이 · 루돌프 · 얼음 성벽"
  ];

  const obstacleGuideImages = {};

  const boss = {
    active: false,
    x: 700,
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

  const PLATFORM_WIDTH = 265;
  const PLATFORM_HEIGHT = 18;
  const PLATFORM_SPEED = 385;
  const PLATFORM_GAP = 68;
  const ROOF_DISTANCE = 7500;

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.ceil(value));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function currentSpeed() {
    return [745, 1180, 815][round];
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

    const heights = [415, 368, 322, 365, 320, 275, 325, 282];

    for (let i = 0; i < heights.length; i++) {
      platforms.push({
        id: i,
        x: 50 + i * (PLATFORM_WIDTH + PLATFORM_GAP),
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
    boss.x = 700;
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

    spawnTimer = 1.2;
    itemTimer = 6;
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

  function openRoundTransition(targetRound) {
    round = targetRound;
    state = "transition";
    transitionKind = "round";
    transitionIntroChanged = true;
    transitionTimer = 2.8;

    ui.transitionRound.textContent = `ROUND ${round + 1} · ${roundNames[round]}`;
    ui.transitionTitle.textContent = roundTitles[round][0];
    ui.transitionMessage.textContent = roundTitles[round][1];
    ui.transition.classList.remove("hidden");

    obstacles = [];
    items = [];
    spawnTimer = 1.3;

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

  function showEnding() {
    state = "ending";
    endingTimer = 0;
    ui.end.classList.add("hidden");

    obstacles = [];
    items = [];
    particles = [];
  }

  function finishGame(won) {
    state = "over";
    failed = !won;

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
    if (state !== "playing" || player.crouching) return;

    if (player.onGround) {
      player.jumpsUsed = 0;
    }

    if (player.jumpsUsed >= 2) return;

    const firstJump = round === 2 ? -780 : -695;
    const secondJump = round === 2 ? -735 : -635;

    player.vy = player.jumpsUsed === 0 ? firstJump : secondJump;
    player.onGround = false;
    player.platformId = null;
    player.jumpsUsed++;

    burst(player.x + 35, player.y + player.h, "#eaf5ff", 5);
  }

  function crouch(active) {
    if (state !== "playing" || round === 1) return;

    player.crouching = Boolean(active && player.onGround);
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

  function isClearSpawnArea(x, y, w, h, padX = 110, padY = 55) {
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

  // 장애물 생성
  function spawnObstacle() {
    const r = Math.random();
    let type;

    if (round === 0) {
      type = r < 0.52 ? "tree" : "ornament";
    } else if (round === 1) {
      type = r < 0.5 ? "stocking" : "gingerbread";
    } else {
      type = r < 0.28 ? "miniSnowman"
        : r < 0.54 ? "snowball"
        : r < 0.76 ? "reindeer"
        : "iceWall";
    }

    const spawnX = round === 1 ? W + 60 : W + 140;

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
      platformId: null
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

      if (!isClearSpawnArea(o.x, o.y, o.w, o.h, 170, 80)) {
        spawnTimer = 0.45;
        return;
      }
    }

    if (round === 1) {
      const available = platforms.filter(p =>
        p.x > player.x + 220 &&
        p.x < W - 40 &&
        !obstacles.some(existing => existing.platformId === p.id)
      );

      if (available.length) {
        const p = available[Math.floor(Math.random() * available.length)];

        o.platformId = p.id;
        o.x = p.x + random(75, 145);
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
        spawnTimer = 0.5;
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
        o.w = 120;
        o.h = 76;
        o.y = GROUND - 208;
      } else {
        o.w = 130;
        o.h = 124;
        o.y = GROUND - o.h;
      }

      const padX = type === "iceWall" ? 240 : 185;
      if (!isClearSpawnArea(o.x, o.y, o.w, o.h, padX, 90)) {
        spawnTimer = 0.5;
        return;
      }
    }

    obstacles.push(o);
  }

  function spawnItem() {
    const types = ["heart", "shield", "star"];
    const type = types[Math.floor(Math.random() * types.length)];

    let floorY = GROUND;
    let x = W + 140;
    let platformId = null;

    if (round === 1 && platforms.length) {
      const available = platforms.filter(p =>
        p.x > player.x + 220 &&
        p.x < W - 40 &&
        !obstacles.some(o => o.platformId === p.id) &&
        !items.some(existing => existing.platformId === p.id)
      );

      if (!available.length) {
        itemTimer = 1.2;
        return;
      }

      const p = available[Math.floor(Math.random() * available.length)];
      floorY = p.y;
      x = p.x + random(80, 145);
      platformId = p.id;
    }

    const y = floorY - random(110, 145);

    if (round !== 1 && !isClearSpawnArea(x, y, 42, 42, 150, 75)) {
      itemTimer = 1.2;
      return;
    }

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
      y: player.y + (player.crouching ? 5 : 9),
      w: player.w - 24,
      h: player.h - (player.crouching ? 10 : 15)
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
      return { x: x + 22, y: o.y + 34, w: o.w - 44, h: o.h - 34 };
    }

    if (o.type === "snowball") {
      return { x: x + 8, y: o.y + 10, w: o.w - 16, h: o.h - 10 };
    }

    if (o.type === "miniSnowman") {
      return { x: x + 8, y: o.y + 6, w: o.w - 16, h: o.h - 8 };
    }

    if (o.type === "reindeer") {
      return { x: x + 16, y: o.y + 14, w: o.w - 32, h: o.h - 22 };
    }

    return { x: x + 10, y: o.y + 10, w: o.w - 20, h: o.h - 10 };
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

  // 보스
  function startBoss() {
    if (boss.active) return;

    boss.active = true;
    boss.phase = "idle";
    boss.timer = 2.2;
    boss.blizzardCooldown = 1;
    boss.appearUntil = elapsed + random(7, 9);

    obstacles = [];
    spawnTimer = 2.0;
  }

  function updateBoss(dt) {
    if (!boss.active || boss.defeated) return;

    boss.y = 205 + Math.sin(performance.now() / 500) * 5;
    boss.blizzardCooldown -= dt;

    if (boss.blizzardCooldown <= 0 && !boss.blizzard) {
      boss.blizzard = true;
      boss.blizzardTimer = 3.4;
      boss.blizzardCooldown = 7.5;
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
        x: shot.x - 15,
        y: shot.y - 15,
        w: 30,
        h: 30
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
      boss.timer = 1.05;
      boss.aimX = player.x + player.w * 0.5;
      boss.aimY = player.y + player.h * 0.5;
    } else if (boss.phase === "warning" && boss.timer <= 0) {
      boss.phase = "attack";
      boss.timer = 0.45;

      const originX = boss.x - 112;
      const originY = boss.y + 92;
      const dx = boss.aimX - originX;
      const dy = boss.aimY - originY;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const speed = 720;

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
      boss.timer = random(3.2, 4.5);
    }
  }

  function findPlatformUnderPlayer(prevBottom, currBottom) {
    const footLeft = player.x + 12;
    const footRight = player.x + player.w - 12;

    for (const p of platforms) {
      const horizontalOverlap = footRight > p.x && footLeft < p.x + p.w;
      const crossedTop = prevBottom <= p.y + 16 && currBottom >= p.y - 2 && currBottom <= p.y + 44;

      if (horizontalOverlap && crossedTop) {
        return p;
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
          item.y = platform.y - 125;
        }
      }
    }

    for (const p of platforms) {
      if (p.x + p.w < -10) {
        const rightmost = Math.max(...platforms.map(item => item.x));
        const latePhase = climbProgress > ROOF_DISTANCE * 0.5;
        const extraGap = latePhase ? random(6, 16) : random(2, 12);

        p.x = Math.max(rightmost + PLATFORM_WIDTH + PLATFORM_GAP + extraGap, W + 20);

        const previousHeight = platforms
          .filter(item => item.x < p.x)
          .sort((a, b) => b.x - a.x)[0]?.y ?? 340;

        const maxStep = latePhase ? 28 : 40;
        const heightChange = random(-maxStep, maxStep);
        p.y = Math.max(260, Math.min(415, previousHeight + heightChange));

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
    const previousBottom = player.y + player.h;

    if (round === 1 && player.onGround) {
      const footLeft = player.x + 12;
      const footRight = player.x + player.w - 12;
      const currentPlatform = platforms.find(p => p.id === player.platformId);

      if (
        !currentPlatform ||
        footRight <= currentPlatform.x ||
        footLeft >= currentPlatform.x + currentPlatform.w
      ) {
        player.onGround = false;
        player.platformId = null;
        player.vy = Math.max(player.vy, 40);
      } else {
        player.floorY = currentPlatform.y;
        player.y = currentPlatform.y - player.h;
      }
    }

    if (!player.onGround) {
      player.vy += 2050 * dt;
      player.y += player.vy * dt;

      if (player.vy > 0) {
        const currentBottom = player.y + player.h;

        if (round === 1) {
          const landing = findPlatformUnderPlayer(previousBottom, currentBottom);

          if (landing) {
            player.y = landing.y - player.h;
            player.vy = 0;
            player.onGround = true;
            player.floorY = landing.y;
            player.platformId = landing.id;
            player.jumpsUsed = 0;
          }
        } else if (currentBottom >= GROUND) {
          player.y = GROUND - player.h;
          player.vy = 0;
          player.onGround = true;
          player.floorY = GROUND;
          player.platformId = null;
          player.jumpsUsed = 0;
        }
      }
    } else {
      player.jumpsUsed = 0;
    }

    if (round === 1 && player.y > H + 10) {
      fallGameOver();
      return;
    }

    if (player.onGround) {
      player.y = player.floorY - player.h;
    }

    player.invincible = Math.max(0, player.invincible - dt);
    player.shield = Math.max(0, player.shield - dt);
  }

  function updateObstacles(dt) {
    for (const o of obstacles) {
      o.prevX = o.x;

      if (round !== 1) {
        o.x -= currentSpeed() * dt;
      }

      o.phase += dt * 5;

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

      if (overlaps(playerBox(), collisionBox)) {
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

    obstacles = obstacles.filter(o => o.x + o.w > -80);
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
          lives = Math.min(3, lives + 1);
          score += 35;
        } else if (item.type === "shield") {
          player.shield = 5;
          score += 35;
          burst(player.x + 35, player.y + 35, "#8ce8ff", 18);
        } else if (item.type === "star") {
          score += 150;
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
        transitionTimer <= 1.95
      ) {
        transitionIntroChanged = true;
        ui.transitionRound.textContent =
          `ROUND ${round + 1} · ${roundNames[round]}`;
        ui.transitionTitle.textContent = roundTitles[round][0];
        ui.transitionMessage.textContent = roundTitles[round][1];
      }

      if (transitionTimer <= 0) {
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
      transitionTimer = 2.2;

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

        const intervals = [1.35, 1.2, 1.35];
        spawnTimer = random(intervals[round], intervals[round] + 0.35);
      }
    } else {
      spawnTimer -= dt;

      if (spawnTimer <= 0) {
        spawnObstacle();
        spawnTimer = random(1.45, 2.05);
      }
    }

    itemTimer -= dt;

    if (itemTimer <= 0) {
      spawnItem();
      itemTimer = random(8.5, 11.5);
    }

    updateObstacles(dt);
    if (state !== "playing") return;

    updateItems(dt);

    screenShake = Math.max(0, screenShake - dt);
    flashTimer = Math.max(0, flashTimer - dt);

    score += dt * (round + 1) * 3;
    updateHud();
  }

  // 배경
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
      gradient.addColorStop(0, "#14234f");
      gradient.addColorStop(1, "#6489bb");
    }

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = round === 0 ? "#e6cb8e" : "#ffe7ae";
    ctx.beginPath();
    ctx.arc(790, 85, 35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = round === 0 ? "#8da3c2" : "#dce6f6";
    ctx.beginPath();
    ctx.arc(805, 72, 32, 0, Math.PI * 2);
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

  function drawSnowGround() {
    ctx.fillStyle = round === 0 ? "#8fa8c2" : "#eaf3ff";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    ctx.fillStyle = round === 0 ? "#6583a3" : "#b8d2ee";
    ctx.fillRect(0, GROUND + 12, W, 8);

    ctx.fillStyle = round === 0 ? "#b2c7de" : "#ffffff";

    for (let x = -20; x < W + 20; x += 100) {
      const xx = x - (worldOffset * 0.8 % 100);
      ctx.fillRect(xx, GROUND - 4, 45, 7);
    }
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

  function drawSkyBackground() {
    drawSky();

    for (let i = 0; i < 8; i++) {
      const x = (i * 180 - worldOffset * 0.22 + 1200) % 1200;
      drawCloud(x, 150 + (i % 3) * 105, 1.1);
    }

    for (let i = 0; i < 6; i++) {
      const x = (i * 205 - worldOffset * 0.45 + 1200) % 1200;
      drawCloud(x, 350 + (i % 2) * 55, 0.8);
    }

    ctx.fillStyle = "#d8eaff";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    ctx.fillStyle = "#a6c8ed";
    ctx.fillRect(0, GROUND + 10, W, 8);
  }

  function drawCloud(x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#d4e7fa";
    ctx.fillRect(0, 18, 110, 25);
    ctx.fillRect(18, 3, 34, 30);
    ctx.fillRect(48, 0, 38, 35);
    ctx.fillRect(75, 13, 25, 25);

    ctx.fillStyle = "#ffffff";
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

    ctx.shadowColor = "rgba(255, 226, 175, 0.35)";
    ctx.shadowBlur = 8;

    ctx.fillStyle = "#df9759";
    ctx.beginPath();
    ctx.arc(x + 24, y + 13, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(x + 10, y + 24, 28, 25, 8);
    ctx.fill();

    ctx.strokeStyle = "#df9759";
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

    ctx.shadowBlur = 0;

    ctx.fillStyle = "#fff9eb";
    ctx.beginPath();
    ctx.arc(x + 19, y + 12, 2.3, 0, Math.PI * 2);
    ctx.arc(x + 29, y + 12, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff9eb";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x + 24, y + 17, 5, 0.1, Math.PI - 0.1);
    ctx.stroke();

    ctx.fillStyle = "#ff5b6b";
    ctx.fillRect(x + 13, y + 29, 22, 4.5);

    ctx.fillStyle = "#ffe38c";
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

    ctx.fillStyle = "#9bbbd4";
    ctx.beginPath();
    ctx.ellipse(x + 38, y + 62 + bob, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#eaf8ff";
    ctx.beginPath();
    ctx.arc(x + 38, y + 32 + bob, 19, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#263d59";
    ctx.fillRect(x + 31, y + 27 + bob, 4, 5);
    ctx.fillRect(x + 43, y + 27 + bob, 4, 5);

    ctx.fillStyle = "#f09a52";
    ctx.beginPath();
    ctx.moveTo(x + 38, y + 32 + bob);
    ctx.lineTo(x + 51, y + 36 + bob);
    ctx.lineTo(x + 38, y + 39 + bob);
    ctx.closePath();
    ctx.fill();

    if (o.spikeHeight > 1) {
      const h = o.spikeHeight;
      const sx = x + 38;
      const baseY = y + 17 + bob;
      const tipY = baseY - h;

      ctx.globalAlpha = Math.min(1, h / 24);
      ctx.fillStyle = "#5bbfe8";
      ctx.strokeStyle = "#e8fbff";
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

  function drawReindeer(o) {
    const bob = Math.sin(o.phase) * 2;

    ctx.save();
    ctx.translate(o.x + o.w, o.y + bob);
    ctx.scale(-1, 1);

    ctx.strokeStyle = "#68402f";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(35, 42); ctx.lineTo(31, 64);
    ctx.moveTo(63, 42); ctx.lineTo(66, 64);
    ctx.moveTo(88, 39); ctx.lineTo(95, 60);
    ctx.stroke();

    ctx.fillStyle = "#302b35";
    ctx.fillRect(25, 60, 12, 6);
    ctx.fillRect(60, 60, 12, 6);
    ctx.fillRect(90, 57, 12, 6);

    ctx.fillStyle = "#b9784c";
    ctx.beginPath();
    ctx.ellipse(56, 36, 40, 19, -0.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f1d2a7";
    ctx.beginPath();
    ctx.ellipse(45, 39, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#a96843";
    ctx.beginPath();
    ctx.ellipse(91, 25, 17, 18, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f0d9b7";
    ctx.beginPath();
    ctx.ellipse(103, 34, 13, 8, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2b2935";
    ctx.beginPath();
    ctx.arc(98, 20, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e9434b";
    ctx.shadowColor = "#ff5964";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(115, 32, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#e9d7b4";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(88, 13); ctx.lineTo(83, 1); ctx.lineTo(74, -4);
    ctx.moveTo(84, 5); ctx.lineTo(94, -4);
    ctx.stroke();

    ctx.restore();
  }

  function drawIceWall(o) {
    const x = o.x, y = o.y;

    ctx.save();

    ctx.shadowColor = "#8ceaff";
    ctx.shadowBlur = 16;

    const g = ctx.createLinearGradient(x, y, x + o.w, y + o.h);
    g.addColorStop(0, "#e6fbff");
    g.addColorStop(0.35, "#72c8ed");
    g.addColorStop(1, "#367eaf");

    ctx.fillStyle = g;
    ctx.strokeStyle = "#e8fbff";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(x + 5, y + o.h);
    ctx.lineTo(x + 5, y + 36);
    ctx.lineTo(x + 28, y + 14);
    ctx.lineTo(x + 48, y + 40);
    ctx.lineTo(x + 70, y + 8);
    ctx.lineTo(x + 92, y + 38);
    ctx.lineTo(x + 110, y + 16);
    ctx.lineTo(x + o.w - 5, y + 44);
    ctx.lineTo(x + o.w - 5, y + o.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 28, y + 14);
    ctx.lineTo(x + 36, y + 72);
    ctx.moveTo(x + 70, y + 8);
    ctx.lineTo(x + 64, y + 80);
    ctx.moveTo(x + 110, y + 16);
    ctx.lineTo(x + 100, y + 74);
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
    else if (o.type === "reindeer") drawReindeer(o);
    else if (o.type === "iceWall") drawIceWall(o);
  }

  // 각 장애물 모양을 이미지로 미리 렌더링
  function buildObstacleGuideImages() {
    const allTypes = ["tree", "ornament", "stocking", "gingerbread", "miniSnowman", "snowball", "reindeer", "iceWall"];

    for (const type of allTypes) {
      const offscreen = document.createElement("canvas");
      offscreen.width = 140;
      offscreen.height = 96;
      const octx = offscreen.getContext("2d");

      const prevCtx = ctx;
      const dummy = {
        type,
        x: 0,
        y: 0,
        w: type === "reindeer" ? 120 : type === "iceWall" ? 130 : 80,
        h: type === "tree" ? 130 : type === "iceWall" ? 124 : 80,
        phase: 0,
        spikeHeight: 0
      };

      let scale = 0.55;
      let tx = 35;
      let ty = 15;

      if (type === "tree") {
        scale = 0.62;
        tx = 43;
        ty = 10;
      } else if (type === "ornament") {
        scale = 0.85;
        tx = 42;
        ty = 36;
      } else if (type === "stocking") {
        scale = 0.85;
        tx = 46;
        ty = 26;
      } else if (type === "gingerbread") {
        scale = 0.95;
        tx = 47;
        ty = 22;
      } else if (type === "miniSnowman") {
        scale = 0.78;
        tx = 40;
        ty = 18;
      } else if (type === "snowball") {
        scale = 0.72;
        tx = 40;
        ty = 22;
      } else if (type === "reindeer") {
        scale = 0.62;
        tx = 32;
        ty = 26;
      } else if (type === "iceWall") {
        scale = 0.56;
        tx = 33;
        ty = 16;
      }

      octx.save();
      octx.translate(tx, ty);
      octx.scale(scale, scale);
      // drawObstacle가 전역 ctx를 사용하므로 임시 교체
      // eslint-disable-next-line no-unused-vars
      const drawWithTempCtx = () => {
        if (type === "tree") drawTree(dummy);
        else if (type === "ornament") drawOrnament(dummy);
        else if (type === "stocking") drawStocking(dummy);
        else if (type === "gingerbread") drawGingerbread(dummy);
        else if (type === "snowball") drawSnowball(dummy);
        else if (type === "miniSnowman") drawMiniSnowman(dummy);
        else if (type === "reindeer") drawReindeer(dummy);
        else if (type === "iceWall") drawIceWall(dummy);
      };

      // 임시로 canvas context를 바꿔서 오프스크린에 그리기
      Object.defineProperty(window, "__guideTempCtx", { value: octx, configurable: true });
      const origStrokeRect = ctx.strokeRect;
      void origStrokeRect;
      void prevCtx;

      // 직접 오프스크린 캔버스에 그리기 위해 2D 메서드 위임 프록시 사용
      const proxy = new Proxy(octx, {
        get(target, prop) {
          const val = target[prop];
          return typeof val === "function" ? val.bind(target) : val;
        },
        set(target, prop, value) {
          target[prop] = value;
          return true;
        }
      });

      const swapCtx = fn => {
        const saved = [
          ctx.fillStyle, ctx.strokeStyle, ctx.lineWidth, ctx.lineCap, ctx.lineJoin,
          ctx.globalAlpha, ctx.shadowColor, ctx.shadowBlur, ctx.font, ctx.textAlign
        ];
        // 오프스크린에 그리기 위해 별도 헬퍼 실행
        void saved;
        fn(proxy);
      };

      swapCtx(p => {
        if (type === "tree") {
          p.fillStyle = "#69432f";
          p.fillRect(35, 96, 16, 34);
          [[43, 0, 5, 68, 81, 68, "#0f5b43"], [43, 34, -2, 104, 88, 104, "#0c503c"], [43, 70, -8, 128, 94, 128, "#0a4436"]].forEach(([x1, y1, x2, y2, x3, y3, col]) => {
            p.fillStyle = col;
            p.beginPath();
            p.moveTo(x1, y1); p.lineTo(x2, y2); p.lineTo(x3, y3);
            p.closePath(); p.fill();
          });
        } else if (type === "ornament") {
          p.fillStyle = "#d7b66c";
          p.fillRect(25, 2, 14, 12);
          p.fillStyle = "#b82e49";
          p.beginPath(); p.arc(32, 36, 27, 0, Math.PI * 2); p.fill();
          p.strokeStyle = "#f6d58d"; p.lineWidth = 3; p.stroke();
        } else if (type === "stocking") {
          p.fillStyle = "#bd304b";
          p.beginPath();
          p.moveTo(11, 3); p.lineTo(43, 3); p.lineTo(43, 35);
          p.quadraticCurveTo(43, 51, 28, 53); p.lineTo(8, 53);
          p.quadraticCurveTo(-2, 50, 5, 40); p.lineTo(16, 29); p.closePath(); p.fill();
          p.fillStyle = "#f5f1df"; p.fillRect(9, 0, 36, 12);
        } else if (type === "gingerbread") {
          p.fillStyle = "#df9759";
          p.beginPath(); p.arc(24, 13, 13, 0, Math.PI * 2); p.fill();
          p.beginPath(); p.roundRect(10, 24, 28, 25, 8); p.fill();
          p.strokeStyle = "#df9759"; p.lineWidth = 8; p.lineCap = "round";
          p.beginPath();
          p.moveTo(12, 29); p.lineTo(3, 40);
          p.moveTo(36, 29); p.lineTo(45, 40);
          p.moveTo(17, 46); p.lineTo(11, 56);
          p.moveTo(31, 46); p.lineTo(37, 56);
          p.stroke();
          p.fillStyle = "#ff5b6b"; p.fillRect(13, 29, 22, 4);
        } else if (type === "miniSnowman") {
          p.fillStyle = "#9bbbd4";
          p.beginPath(); p.ellipse(38, 62, 26, 20, 0, 0, Math.PI * 2); p.fill();
          p.fillStyle = "#eaf8ff";
          p.beginPath(); p.arc(38, 32, 19, 0, Math.PI * 2); p.fill();
          p.fillStyle = "#263d59";
          p.fillRect(31, 27, 4, 5); p.fillRect(43, 27, 4, 5);
          p.fillStyle = "#f09a52";
          p.beginPath(); p.moveTo(38, 32); p.lineTo(51, 36); p.lineTo(38, 39); p.closePath(); p.fill();
        } else if (type === "snowball") {
          p.fillStyle = "#a9c8e9";
          p.beginPath(); p.arc(41, 39, 35, 0, Math.PI * 2); p.fill();
          p.fillStyle = "#edf7ff";
          p.beginPath(); p.arc(30, 26, 25, 0, Math.PI * 2); p.fill();
        } else if (type === "reindeer") {
          p.save(); p.translate(120, 0); p.scale(-1, 1);
          p.strokeStyle = "#68402f"; p.lineWidth = 7; p.lineCap = "round";
          p.beginPath(); p.moveTo(35, 42); p.lineTo(31, 64); p.moveTo(63, 42); p.lineTo(66, 64); p.moveTo(88, 39); p.lineTo(95, 60); p.stroke();
          p.fillStyle = "#b9784c"; p.beginPath(); p.ellipse(56, 36, 40, 19, -0.04, 0, Math.PI * 2); p.fill();
          p.fillStyle = "#a96843"; p.beginPath(); p.ellipse(91, 25, 17, 18, -0.25, 0, Math.PI * 2); p.fill();
          p.fillStyle = "#e9434b"; p.beginPath(); p.arc(115, 32, 7, 0, Math.PI * 2); p.fill();
          p.strokeStyle = "#e9d7b4"; p.lineWidth = 4;
          p.beginPath(); p.moveTo(88, 13); p.lineTo(83, 1); p.lineTo(74, -4); p.moveTo(84, 5); p.lineTo(94, -4); p.stroke();
          p.restore();
        } else if (type === "iceWall") {
          const g = p.createLinearGradient(0, 0, 130, 124);
          g.addColorStop(0, "#e6fbff"); g.addColorStop(0.4, "#72c8ed"); g.addColorStop(1, "#367eaf");
          p.fillStyle = g; p.strokeStyle = "#e8fbff"; p.lineWidth = 4;
          p.beginPath();
          p.moveTo(5, 124); p.lineTo(5, 36); p.lineTo(28, 14); p.lineTo(48, 40);
          p.lineTo(70, 8); p.lineTo(92, 38); p.lineTo(110, 16); p.lineTo(125, 44); p.lineTo(125, 124);
          p.closePath(); p.fill(); p.stroke();
        }
      });

      octx.restore();

      const img = new Image();
      img.src = offscreen.toDataURL();
      obstacleGuideImages[type] = img;
    }
  }

  // 라운드 시작 전 이미지 + 장애물 안내 패널
  function drawRoundObstaclePreview() {
    if (transitionKind !== "round") return;

    const list = roundObstacleGuides[round] || [];
    if (!list.length) return;

    const cardW = 156;
    const gap = 14;
    const totalW = list.length * cardW + (list.length - 1) * gap;
    const startX = (W - totalW) / 2;
    const panelY = 224;

    ctx.save();

    ctx.fillStyle = "rgba(8, 18, 36, 0.94)";
    ctx.beginPath();
    ctx.roundRect(startX - 20, panelY - 38, totalW + 40, 186, 18);
    ctx.fill();

    ctx.strokeStyle = "#f6d78b";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = "#ffe59e";
    ctx.textAlign = "left";
    ctx.fillText(
      `ROUND ${round + 1} · ${roundNames[round]} 장애물 가이드`,
      startX - 4,
      panelY - 14
    );

    list.forEach((entry, idx) => {
      const boxX = startX + idx * (cardW + gap);
      const boxY = panelY;

      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, cardW, 128, 12);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const img = obstacleGuideImages[entry.type];
      if (img && img.complete) {
        ctx.drawImage(img, boxX + (cardW - 110) / 2, boxY + 6, 110, 74);
      }

      ctx.font = "bold 13px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(entry.name, boxX + cardW / 2, boxY + 96);

      ctx.font = "11.5px sans-serif";
      ctx.fillStyle = "#f7dc94";
      ctx.fillText(entry.tip, boxX + cardW / 2, boxY + 114);
    });

    ctx.restore();
  }

  // 각진 얼음 조각 형태의 거대 눈사람 보스
  function drawGiantSnowman() {
    if (!boss.active || boss.defeated) return;

    const x = boss.x, y = boss.y;
    const glow = 0.55 + Math.sin(performance.now() / 260) * 0.12;

    ctx.save();
    ctx.translate(x, y);

    const aura = ctx.createRadialGradient(0, 65, 28, 0, 65, 185);
    aura.addColorStop(0, `rgba(160,235,255,${glow * 0.34})`);
    aura.addColorStop(1, "rgba(80,160,255,0)");

    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 75, 185, 190, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyGrad = ctx.createLinearGradient(-85, 20, 90, 190);
    bodyGrad.addColorStop(0, "#f4fdff");
    bodyGrad.addColorStop(0.38, "#bcecff");
    bodyGrad.addColorStop(1, "#4e9bd0");

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#e8fbff";
    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.moveTo(-55, 38);
    ctx.lineTo(-82, 64);
    ctx.lineTo(-92, 112);
    ctx.lineTo(-72, 160);
    ctx.lineTo(-38, 190);
    ctx.lineTo(38, 190);
    ctx.lineTo(72, 160);
    ctx.lineTo(92, 112);
    ctx.lineTo(82, 64);
    ctx.lineTo(55, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.48)";
    ctx.beginPath();
    ctx.moveTo(-55, 38);
    ctx.lineTo(-8, 62);
    ctx.lineTo(-38, 190);
    ctx.lineTo(-72, 160);
    ctx.lineTo(-92, 112);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(55,135,190,0.28)";
    ctx.beginPath();
    ctx.moveTo(55, 38);
    ctx.lineTo(8, 62);
    ctx.lineTo(38, 190);
    ctx.lineTo(72, 160);
    ctx.lineTo(92, 112);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 62);
    ctx.lineTo(-38, 190);
    ctx.moveTo(8, 62);
    ctx.lineTo(38, 190);
    ctx.moveTo(-82, 64);
    ctx.lineTo(-25, 100);
    ctx.lineTo(-8, 62);
    ctx.moveTo(82, 64);
    ctx.lineTo(25, 100);
    ctx.lineTo(8, 62);
    ctx.stroke();

    const headGrad = ctx.createLinearGradient(-55, -65, 55, 55);
    headGrad.addColorStop(0, "#f6ffff");
    headGrad.addColorStop(0.5, "#c7f0ff");
    headGrad.addColorStop(1, "#72b8e1");

    ctx.fillStyle = headGrad;
    ctx.strokeStyle = "#f4fdff";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(-42, -35);
    ctx.lineTo(-35, -55);
    ctx.lineTo(0, -68);
    ctx.lineTo(35, -55);
    ctx.lineTo(45, -30);
    ctx.lineTo(48, 15);
    ctx.lineTo(25, 48);
    ctx.lineTo(-25, 48);
    ctx.lineTo(-48, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.moveTo(-42, -35);
    ctx.lineTo(0, -68);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-25, 48);
    ctx.lineTo(-48, 15);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(58,139,195,0.28)";
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(35, -55);
    ctx.lineTo(45, -30);
    ctx.lineTo(48, 15);
    ctx.lineTo(25, 48);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#8fe7ff";
    ctx.strokeStyle = "#eaffff";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(-48, -43);
    ctx.lineTo(-42, -83);
    ctx.lineTo(-19, -61);
    ctx.lineTo(0, -108);
    ctx.lineTo(18, -62);
    ctx.lineTo(43, -86);
    ctx.lineTo(48, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-42, -83);
    ctx.lineTo(-22, -46);
    ctx.moveTo(0, -108);
    ctx.lineTo(0, -45);
    ctx.moveTo(43, -86);
    ctx.lineTo(22, -46);
    ctx.stroke();

    ctx.strokeStyle = "#24415f";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-43, -20);
    ctx.lineTo(-17, -12);
    ctx.moveTo(43, -20);
    ctx.lineTo(17, -12);
    ctx.stroke();

    ctx.shadowColor = "#ff263f";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#8f102c";
    ctx.beginPath();
    ctx.ellipse(-23, -2, 10, 7, -0.12, 0, Math.PI * 2);
    ctx.ellipse(23, -2, 10, 7, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#3b91c4";
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(0, 2);
    ctx.lineTo(5, 12);
    ctx.lineTo(15, 18);
    ctx.lineTo(2, 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#243d59";
    ctx.beginPath();
    ctx.moveTo(-27, 32);
    ctx.lineTo(0, 39);
    ctx.lineTo(28, 30);
    ctx.lineTo(22, 49);
    ctx.lineTo(-19, 49);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f4fdff";
    ctx.fillRect(-16, 38, 32, 7);

    ctx.strokeStyle = "#8bdfff";
    ctx.lineWidth = 15;
    ctx.lineCap = "square";
    ctx.beginPath();
    ctx.moveTo(-68, 92);
    ctx.lineTo(-105, 75);
    ctx.lineTo(-132, 38);
    ctx.moveTo(68, 92);
    ctx.lineTo(105, 75);
    ctx.lineTo(132, 38);
    ctx.stroke();

    ctx.strokeStyle = "#e8fbff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-105, 75);
    ctx.lineTo(-132, 38);
    ctx.moveTo(105, 75);
    ctx.lineTo(132, 38);
    ctx.stroke();

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 20px sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#214d78";
    ctx.strokeText("FROST KING", x, y - 130);
    ctx.fillStyle = "#e9fbff";
    ctx.fillText("FROST KING", x, y - 130);
  }

  function drawIceWarning() {
    if (!boss.active || boss.phase !== "warning") return;

    const originX = boss.x - 112;
    const originY = boss.y + 92;
    const pulse = 0.45 + Math.sin(performance.now() / 75) * 0.2;

    ctx.save();
    ctx.setLineDash([10, 9]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(147,235,255,${pulse})`;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(boss.aimX, boss.aimY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(111,220,255,${pulse})`;
    ctx.beginPath();
    ctx.arc(boss.aimX, boss.aimY, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#effdff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#174b75";
    ctx.strokeText("조준 중! 발사 전에 이동하세요", boss.aimX, boss.aimY - 28);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("조준 중! 발사 전에 이동하세요", boss.aimX, boss.aimY - 28);

    ctx.restore();
  }

  function drawIceAttack() {
    if (!boss.projectile) return;

    const shot = boss.projectile;

    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(shot.rotation);

    ctx.shadowColor = "#8ceaff";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#8fe7ff";
    ctx.strokeStyle = "#f2ffff";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(2, -15);
    ctx.lineTo(-19, -8);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-19, 8);
    ctx.lineTo(2, 15);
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
    fog.addColorStop(0, `rgba(210,237,250,${0.48 * pulse})`);
    fog.addColorStop(0.45, `rgba(230,246,255,${0.68 * pulse})`);
    fog.addColorStop(1, `rgba(185,220,243,${0.54 * pulse})`);

    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = 0.78;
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

    ctx.globalAlpha = 0.48;
    ctx.fillStyle = "#f8fdff";

    for (let i = 0; i < 20; i++) {
      const x = (i * 83 + time * 0.35) % (W + 100) - 50;
      const y = (i * 59 + time * 0.17) % H;

      ctx.beginPath();
      ctx.ellipse(x, y, 18 + (i % 3) * 8, 8 + (i % 4) * 4, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    const centerFog = ctx.createRadialGradient(W / 2, H / 2, 70, W / 2, H / 2, 430);
    centerFog.addColorStop(0, "rgba(240,250,255,0.12)");
    centerFog.addColorStop(0.7, "rgba(238,249,255,0.26)");
    centerFog.addColorStop(1, "rgba(225,243,255,0.08)");

    ctx.globalAlpha = 1;
    ctx.fillStyle = centerFog;
    ctx.fillRect(0, 0, W, H);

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
      ctx.scale(1, 0.68);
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

  function drawSnow() {
    ctx.fillStyle = "#ffffff";

    for (const flake of snow) {
      ctx.globalAlpha = 0.55 + flake.size * 0.12;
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
      ctx.fillText("보호막 아이템을 획득하세요", W - 20, 32);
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
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#39729b";
      ctx.lineWidth = 4;
      ctx.strokeText("눈보라가 몰아친다!", W / 2, 85);
      ctx.fillText("눈보라가 몰아친다!", W / 2, 85);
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

    // 썰매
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
      { x: 0, y: 0, delay: 0.2, scale: 0.82 },
      { x: 68, y: -3, delay: 0.45, scale: 0.78 },
      { x: 135, y: -1, delay: 0.7, scale: 0.85 },
      { x: 36, y: -57, delay: 0.95, scale: 0.72 },
      { x: 105, y: -55, delay: 1.2, scale: 0.75 },
      { x: 174, y: -52, delay: 1.45, scale: 0.7 }
    ];

    gifts.forEach((gift, index) => {
      const progress = Math.min(1, Math.max(0, (endingTimer - gift.delay) / 0.58));
      const eased = 1 - Math.pow(1 - progress, 3);

      const startX = 970 + index * 18;
      const startY = 250 + index * 8;

      const targetX = 345 + gift.x;
      const targetY = 300 + gift.y;

      const x = startX + (targetX - startX) * eased;
      const y = startY + (targetY - startY) * eased - Math.sin(progress * Math.PI) * 45;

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
    const duration = transitionKind === "round" ? 2.8 : 2.2;
    const progress = Math.max(0, Math.min(1, 1 - transitionTimer / duration));

    ctx.save();
    ctx.globalAlpha = Math.max(0.45, 1 - progress * 0.25);
    drawGame();
    ctx.restore();

    drawRoundObstaclePreview();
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