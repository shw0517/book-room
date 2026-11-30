/* 책 꽂는 방. 기록은 이 브라우저(localStorage)에만 둔다. */
(() => {
  'use strict';

  const KEY = 'book-room.v1';
  const CAP = 100;  // 책장 하나에 들어가는 책
  const ROW = 20;   // 한 단에 들어가는 책
  const ROWS = 5;
  const PILE = 10;  // 책상 위 한 더미

  const CLOTH = [
    { id: 'red', name: '주홍', c: '#cf4530' },
    { id: 'orange', name: '감', c: '#e2892a' },
    { id: 'ochre', name: '황토', c: '#c58f2c' },
    { id: 'ivory', name: '미색', c: '#ebe2cd' },
    { id: 'pink', name: '분홍', c: '#e6a3b0' },
    { id: 'maroon', name: '자주', c: '#7b2238' },
    { id: 'plum', name: '보라', c: '#5d3d8a' },
    { id: 'navy', name: '남색', c: '#22306b' },
    { id: 'sky', name: '하늘', c: '#6aa3d8' },
    { id: 'slate', name: '회청', c: '#66798e' },
    { id: 'green', name: '진녹', c: '#1f5a45' },
    { id: 'black', name: '먹', c: '#27272c' },
  ];
  // 라벨의 색 띠는 다 읽은 해를 뜻한다
  const BANDS = ['#cf4530', '#e0a01e', '#2f7d5b', '#2f5fa8', '#7a4a9e', '#5a606b'];
  const PAINTS = [
    { id: 'jade', name: '옥색', h: 172, wall: '#b9d4c8', rug: '#5f8576' },
    { id: 'sky', name: '하늘', h: 235, wall: '#bacde3', rug: '#5b7694' },
    { id: 'lilac', name: '라일락', h: 300, wall: '#cfc3e1', rug: '#77648f' },
    { id: 'apricot', name: '살구', h: 62, wall: '#eccfb2', rug: '#a8734f' },
    { id: 'grass', name: '풀빛', h: 128, wall: '#c6d6ad', rug: '#6d8552' },
    { id: 'night', name: '회벽', h: 215, wall: '#cdc7be', rug: '#5a6472' },
  ];
  // 고를 수 있는 캐릭터(받아 온 꼬마 모델)
  const AVATARS = ['female-a', 'female-b', 'female-c', 'female-d', 'female-e', 'female-f', 'male-a', 'male-b', 'male-c', 'male-d', 'male-e', 'male-f', 'male-g'];
  const SORTS = [
    ['added', '꽂은 순서'],
    ['color', '색깔별'],
    ['height', '키 순서'],
    ['author', '지은이순'],
    ['title', '제목순'],
    ['rating', '별점순'],
  ];
  // 예시 책. 쪽수와 읽은 날, 별점은 예시로 넣은 값이다.
  const SAMPLE = [
    ['데미안', '헤르만 헤세', 248], ['어린 왕자', '생텍쥐페리', 136], ['이방인', '알베르 카뮈', 184],
    ['1984', '조지 오웰', 444], ['동물농장', '조지 오웰', 160], ['채식주의자', '한강', 276],
    ['소년이 온다', '한강', 216], ['작별하지 않는다', '한강', 332], ['토지 1', '박경리', 448],
    ['난장이가 쏘아올린 작은 공', '조세희', 352], ['죄와 벌', '도스토옙스키', 816], ['안나 카레니나 1', '톨스토이', 596],
    ['오만과 편견', '제인 오스틴', 560], ['위대한 개츠비', '스콧 피츠제럴드', 264], ['호밀밭의 파수꾼', 'J. D. 샐린저', 288],
    ['노인과 바다', '어니스트 헤밍웨이', 144], ['변신', '프란츠 카프카', 152], ['백년의 고독', '가르시아 마르케스', 616],
    ['참을 수 없는 존재의 가벼움', '밀란 쿤데라', 520], ['설국', '가와바타 야스나리', 164], ['노르웨이의 숲', '무라카미 하루키', 572],
    ['코스모스', '칼 세이건', 720], ['사피엔스', '유발 하라리', 636], ['총, 균, 쇠', '재레드 다이아몬드', 752],
    ['이기적 유전자', '리처드 도킨스', 632], ['월든', '헨리 데이비드 소로', 500], ['자기만의 방', '버지니아 울프', 176],
    ['프랑켄슈타인', '메리 셸리', 320], ['파우스트', '괴테', 580], ['햄릿', '윌리엄 셰익스피어', 240],
    ['모비 딕', '허먼 멜빌', 720], ['돈키호테 1', '세르반테스', 784], ['수레바퀴 아래서', '헤르만 헤세', 280],
    ['싯다르타', '헤르만 헤세', 200], ['페스트', '알베르 카뮈', 400], ['달과 6펜스', '서머싯 몸', 328],
    ['앵무새 죽이기', '하퍼 리', 480], ['연금술사', '파울로 코엘료', 280], ['무진기행', '김승옥', 400],
    ['광장', '최인훈', 320],
  ];

  // 예시 이웃. 진짜 사람이 아니고, 감상도 예시로 지어 넣은 글이다. pick은 SAMPLE의 순번.
  const NEIGHBORS = [
    {
      id: 'n1', name: '달팽이 서재', word: '천천히 읽고 오래 기억하려고 해.', open: true, paint: 'apricot',
      // 가구(보통 방 9x7m 기준). 안락의자 둘이 책 읽는 자리 둘이다.
      items: {
        desk: { k: 'desk', x: 2.85, z: -3.13, r: 0 },
        rugA: { k: 'rugRectangle', x: -1.6, z: 1.1, r: 1 },
        lampA: { k: 'lampRoundFloor', x: -4.05, z: -0.7, r: 0 },
        seatA: { k: 'loungeChair', x: -3.75, z: 0.3, r: 1 },
        tableA: { k: 'sideTable', x: -4.0, z: 1.25, r: 1 },
        seatB: { k: 'loungeChair', x: -3.75, z: 2.2, r: 1 },
        plantA: { k: 'pottedPlant', x: 4.05, z: -3.05, r: 0 },
        coatA: { k: 'coatRackStanding', x: 4.1, z: 1.2, r: 0 },
      },
      // 지금 이 집에서 책 읽는 사람(예시). seat: 앉은 가구, sec: 들어갔을 때 이미 읽은 시간(초)
      // 집주인은 주인 자리(책상 의자)에, 손님 하나는 안락의자에
      readers: [
        { seat: 'desk', avatar: 'male-a', sec: 4386, color: '#3d5a80', who: '집주인' },
        { seat: 'seatA', avatar: 'male-c', sec: 1427, color: '#8a3b3b', who: '손님' },
      ],
      pick: [0, 1, 5, 6, 7, 9, 19, 26, 32, 33, 37, 38, 39, 13, 16],
      reviews: {
        0: '스무 살에 읽었을 때랑 지금이랑 밑줄 긋는 데가 달라서 놀랐어. 또 십 년 뒤에 읽어 볼 거야.',
        6: '다 읽고 한참 책을 덮지 못했어. 빨리 읽으면 안 되는 책이야.',
        26: '혼자 쓸 방과 시간이 왜 필요한지, 읽는 내내 고개를 끄덕였어.',
      },
    },
    {
      id: 'n2', name: '새벽 세 시', word: '과학책이랑 두꺼운 책 담당.', open: true, paint: 'night', light: 'night',
      readers: [{ seat: 'desk', avatar: 'female-d', sec: 2714, color: '#5b4a8a', who: '집주인' }],
      pick: [21, 22, 23, 24, 3, 10, 17, 30, 31, 27, 11, 28],
      reviews: {
        21: '별 얘기인 줄 알았는데 사람 얘기였어. 밤에 읽어서 더 좋았나 봐.',
        23: '한 달 걸렸어. 반쯤부터는 지도를 옆에 펴 놓고 읽었어.',
        30: '고래 얘기가 끝없이 나와서 두 번 덮었다가 세 번째에 끝냈어. 끝내길 잘했어.',
      },
    },
    { id: 'n3', name: '모모네', word: '', open: false, pick: [] },
    {
      // 꾸미면 어디까지 되는지 보여 주는 예시 집. 벽 책장, 2층 난간, 벽난로, 샹들리에는 room3d.js의 buildLibrary()가 그린다.
      id: 'n4', name: '끝판왕 서재', word: '벽마다 책, 불 켜진 벽난로. 이렇게까지 꾸밀 수 있어.', open: true, paint: 'night', light: 'night',
      size: 'l', theme: 'library',
      caseAt: { x: 5.85, z: 1.0, r: 3 }, // 만지는 책장은 오른쪽 벽에(뒤 벽과 왼쪽 벽은 벽 책장, 오른쪽 안쪽은 계단)
      // 가구(큰 방 12x9m 기준). 깔개 둘레에 소파와 안락의자 둘, 뒤쪽에 큰 책상.
      items: {
        desk: { k: 'desk', x: 3.0, z: -2.55, r: 0 },
        sofa: { k: 'loungeSofa', x: 0, z: -0.55, r: 0 },
        tableA: { k: 'tableCoffee', x: 0, z: 0.75, r: 0 },
        seatA: { k: 'loungeChair', x: -2.05, z: 0.85, r: 1 },
        seatB: { k: 'loungeChair', x: 2.05, z: 0.85, r: 3 },
        lampA: { k: 'lampRoundFloor', x: -1.75, z: -0.85, r: 0 },
        sideA: { k: 'sideTable', x: 1.65, z: -0.85, r: 0 },
        plantA: { k: 'pottedPlant', x: 5.0, z: 2.0, r: 0 },
      },
      readers: [
        { seat: 'desk', avatar: 'male-c', sec: 5220, color: '#5a1f1b', who: '집주인' },
        { seat: 'sofa', avatar: 'female-d', sec: 1980, color: '#27324a', who: '손님' },
        { seat: 'seatA', avatar: 'male-a', sec: 860, color: '#3f2a1d', who: '손님' },
      ],
      pick: [2, 4, 8, 11, 12, 14, 15, 18, 20, 25, 29, 34, 35, 36, 3, 10, 17],
      reviews: {
        2: '불 앞에서 천천히 다시 읽었어. 두 번째가 더 좋았어.',
        12: '밤새 읽고 새벽에 덮었어. 이 방에서 읽으려고 아껴 뒀던 책이야.',
      },
    },
    {
      // 마을 사람이 다 같이 쓰는 공공 도서관(예시). 서가, 분류 표지, 열람 탁자, 천장 조명은 room3d.js의 buildPublib()가 그린다.
      // 나무 의자는 열람 탁자에 맞춰 둔다(탁자 가장자리에서 사람까지 0.22m). 빈자리에는 나도 앉을 수 있다.
      id: 'n5', name: '마을 도서관', word: '누구나 들어와 앉아서 읽는 곳.', open: true, paint: 'jade', light: 'day',
      size: 'l', theme: 'publib',
      caseAt: { x: 5.85, z: 0.2, r: 3 }, // 새로 들어온 책
      items: {
        desk: { k: 'desk', x: 4.3, z: 1.9, r: 1 }, // 대출·반납 책상
        c1n1: { k: 'chair', x: -4.4, z: 0.95, r: 0 }, c1n2: { k: 'chair', x: -3.6, z: 0.95, r: 0 }, c1n3: { k: 'chair', x: -2.8, z: 0.95, r: 0 },
        c1s1: { k: 'chair', x: -4.4, z: 2.55, r: 2 }, c1s2: { k: 'chair', x: -3.6, z: 2.55, r: 2 }, c1s3: { k: 'chair', x: -2.8, z: 2.55, r: 2 },
        c2n1: { k: 'chair', x: -1.4, z: 0.95, r: 0 }, c2n2: { k: 'chair', x: -0.6, z: 0.95, r: 0 }, c2n3: { k: 'chair', x: 0.2, z: 0.95, r: 0 },
        c2s1: { k: 'chair', x: -1.4, z: 2.55, r: 2 }, c2s2: { k: 'chair', x: -0.6, z: 2.55, r: 2 }, c2s3: { k: 'chair', x: 0.2, z: 2.55, r: 2 },
        sofa: { k: 'loungeSofa', x: 4.9, z: -2.4, r: 3 }, // 편히 읽는 구석
        seatA: { k: 'loungeChair', x: 3.4, z: -1.6, r: 0 }, // 엘리베이터(뒤 벽 x 4.2) 앞을 비운다
        lampA: { k: 'lampRoundFloor', x: 5.4, z: -3.95, r: 0 },
        plantA: { k: 'pottedPlant', x: -5.4, z: 3.9, r: 0 },
      },
      readers: [
        { seat: 'desk', avatar: 'female-b', sec: 6120, color: '#3f2a1d', who: '사서' },
        { seat: 'c1n2', avatar: 'male-b', sec: 2410, color: '#5a1f1b', who: '이웃' },
        { seat: 'c1s3', avatar: 'female-c', sec: 1730, color: '#27324a', who: '이웃' },
        { seat: 'c2n1', avatar: 'male-d', sec: 980, color: '#2f3b2a', who: '이웃' },
        { seat: 'c2s2', avatar: 'female-e', sec: 3300, color: '#7a5a35', who: '이웃' },
        { seat: 'sofa', avatar: 'male-e', sec: 420, color: '#8c3b26', who: '이웃' },
      ],
      pick: [1, 5, 6, 7, 9, 13, 16, 19, 21, 22, 23, 26, 30, 32, 33, 37, 38, 39],
      reviews: { 6: '도서관 창가 자리에서 다 읽었어. 다들 조용히 넘기는 소리가 좋았어.' },
    },
  ];

  // 마을 도서관의 층. 1층은 NEIGHBORS의 n5이고, 2~5층은 n5를 바탕으로 만든다. 엘리베이터로 오간다(마을에는 1층만 집으로 선다).
  const LIB_FLOORS = [
    { n: 1, name: '1층 · 대출과 열람' },
    // style: 층마다 다른 모습(room3d.js의 PUB_STYLE). lit 따뜻한 나무와 안락의자 구석, hist 짙은 나무와 지구본·지도·긴 탁자,
    // sci 하얀 벽과 그림 액자·행성 모형·이젤, view 유리벽과 화분·빈백
    { n: 2, name: '2층 · 문학', style: 'lit', labels: ['810 한국 문학', '820 중국 문학', '830 일본 문학', '840 영미 문학', '850 독일 문학'],
      readers: [['sofaA', 'female-a', 1520], ['armL', 'male-c', 2890], ['win2', 'female-d', 640]], pick: [0, 2, 4, 8, 11, 12, 14, 15, 18, 20, 25, 29] },
    { n: 3, name: '3층 · 인문과 역사', style: 'hist', labels: ['100 철학', '200 종교', '300 사회과학', '900 역사', '980 지리'],
      readers: [['ln2', 'male-a', 3410], ['ls3', 'female-f', 1210], ['kc2', 'male-g', 760]], pick: [3, 10, 17, 21, 22, 23, 24, 27, 28, 31] },
    { n: 4, name: '4층 · 과학과 예술', style: 'sci', labels: ['400 자연과학', '500 기술과학', '600 예술', '700 언어', '000 총류'],
      readers: [['tn1', 'female-c', 980], ['ts3', 'male-b', 2200]], pick: [21, 22, 30, 31, 34, 35, 36, 37] },
    { n: 5, name: '5층 · 전망 열람실', style: 'view', lounge: true,
      readers: [['lnS1', 'female-e', 1880], ['lnC2', 'male-d', 520], ['lnC4', 'female-b', 3050]], pick: [1, 5, 6, 9, 13, 16, 19, 26] },
  ];
  // 5층 전망 열람실: 왼쪽 큰 창을 보고 소파와 안락의자가 줄지어 있다
  const LOUNGE_ITEMS = {
    desk: { k: 'desk', x: 4.3, z: 1.9, r: 1 },
    lnS1: { k: 'loungeSofa', x: -4.5, z: -2.2, r: 3 }, lnS2: { k: 'loungeSofa', x: -4.5, z: 0.4, r: 3 }, lnS3: { k: 'loungeSofa', x: -4.5, z: 3.0, r: 3 },
    lnC1: { k: 'loungeChair', x: -2.2, z: -2.6, r: 3 }, lnC2: { k: 'loungeChair', x: -2.2, z: -1.2, r: 3 }, lnC3: { k: 'loungeChair', x: -2.2, z: 0.2, r: 3 },
    lnC4: { k: 'loungeChair', x: -2.2, z: 1.6, r: 3 }, lnC5: { k: 'loungeChair', x: -2.2, z: 3.0, r: 3 },
    lnT1: { k: 'sideTable', x: -3.25, z: -0.9, r: 0 }, lnT2: { k: 'sideTable', x: -3.25, z: 1.7, r: 0 },
    plantA: { k: 'pottedPlant', x: 1.2, z: -3.9, r: 0 }, plantB: { k: 'pottedPlant', x: -5.4, z: 4.0, r: 0 },
    plantC: { k: 'pottedPlant', x: -5.5, z: -0.9, r: 0 }, plantD: { k: 'pottedPlant', x: -5.5, z: 1.7, r: 0 }, // 유리벽 따라 화분
    plantE: { k: 'pottedPlant', x: -1.4, z: -4.0, r: 0 }, plantF: { k: 'pottedPlant', x: 2.7, z: -4.0, r: 0 }, plantG: { k: 'pottedPlant', x: -5.4, z: -4.0, r: 0 },
    lampA: { k: 'lampRoundFloor', x: 0.4, z: 0.4, r: 0 },
  };
  // 층마다 따로 짠 가구(큰 방 12x9m). 서가, 탁자, 진열장 같은 붙박이는 room3d.js의 PUB_LAYOUT이 그린다.
  // 나무 의자는 열람 탁자 가장자리에서 0.35m(1층 탁자와 같은 거리라 앉은 자세와 책 높이가 맞는다)
  const DESK_INFO = { k: 'desk', x: 4.3, z: 1.9, r: 1 }; // 안내 책상(층마다 같은 자리)
  const FLOOR_ITEMS = {
    // 2층 문학: 소설 라운지. 둥근 깔개 둘레에 마주 보는 소파 둘과 안락의자 둘, 창마다 창가 긴 의자, 스탠드
    2: {
      desk: DESK_INFO,
      rugL: { k: 'rugRound', x: -1.0, z: 0.4, r: 0 },
      sofaA: { k: 'loungeSofa', x: -1.0, z: -1.15, r: 0 }, sofaB: { k: 'loungeSofa', x: -1.0, z: 1.95, r: 2 },
      armL: { k: 'loungeChair', x: -3.15, z: 0.4, r: 1 }, armR: { k: 'loungeChair', x: 1.15, z: 0.4, r: 3 },
      tableL: { k: 'tableCoffee', x: -1.0, z: 0.4, r: 0 },
      lampA: { k: 'lampRoundFloor', x: -3.2, z: -1.0, r: 0 }, lampB: { k: 'lampRoundFloor', x: 1.2, z: 1.9, r: 0 },
      sideA: { k: 'sideTable', x: -3.2, z: 1.65, r: 0 },
      win1: { k: 'benchCushion', x: -5.55, z: -2.6, r: 1 }, win2: { k: 'benchCushion', x: -5.55, z: 0, r: 1 }, win3: { k: 'benchCushion', x: -5.55, z: 2.6, r: 1 },
      plantA: { k: 'pottedPlant', x: -5.45, z: 4.05, r: 0 }, plantB: { k: 'pottedPlant', x: 5.45, z: -0.25, r: 0 },
    },
    // 3층 인문·역사: 옛 서고. 긴 참나무 탁자에 나무 의자 여덟, 왼쪽 창가 열람 칸 셋(창을 보고 앉는다)
    3: {
      desk: DESK_INFO,
      ln1: { k: 'chair', x: -2.0, z: 0.1, r: 0 }, ln2: { k: 'chair', x: -0.7, z: 0.1, r: 0 }, ln3: { k: 'chair', x: 0.6, z: 0.1, r: 0 }, ln4: { k: 'chair', x: 1.9, z: 0.1, r: 0 },
      ls1: { k: 'chair', x: -2.0, z: 1.7, r: 2 }, ls2: { k: 'chair', x: -0.7, z: 1.7, r: 2 }, ls3: { k: 'chair', x: 0.6, z: 1.7, r: 2 }, ls4: { k: 'chair', x: 1.9, z: 1.7, r: 2 },
      kc1: { k: 'chair', x: -4.9, z: -2.6, r: 3 }, kc2: { k: 'chair', x: -4.9, z: 0, r: 3 }, kc3: { k: 'chair', x: -4.9, z: 2.6, r: 3 },
      lampA: { k: 'lampRoundFloor', x: 2.9, z: 3.95, r: 0 },
    },
    // 4층 과학·예술: 갤러리와 실험실. 흰 열람 탁자 하나, 나머지는 작업 공간(조각, 이젤, 망원경은 room3d.js)
    4: {
      desk: DESK_INFO,
      tn1: { k: 'chair', x: 0.6, z: 1.6, r: 0 }, tn2: { k: 'chair', x: 1.4, z: 1.6, r: 0 }, tn3: { k: 'chair', x: 2.2, z: 1.6, r: 0 },
      ts1: { k: 'chair', x: 0.6, z: 3.2, r: 2 }, ts2: { k: 'chair', x: 1.4, z: 3.2, r: 2 }, ts3: { k: 'chair', x: 2.2, z: 3.2, r: 2 },
      plantA: { k: 'pottedPlant', x: 5.45, z: -3.95, r: 0 }, plantB: { k: 'pottedPlant', x: -5.45, z: 4.05, r: 0 },
    },
  };
  function libFloor(f) {
    const base = NEIGHBORS.find(n => n.id === 'n5');
    if (f.n === 1) return base;
    const items = f.lounge ? LOUNGE_ITEMS : FLOOR_ITEMS[f.n] || base.items;
    return { ...base, id: `n5-${f.n}`, items, pick: f.pick, reviews: {},
      readers: f.readers.map(([seat, avatar, sec], i) => ({ seat, avatar, sec, color: ['#3d6e8f', '#c46a4a', '#5b8a5a', '#8a5a8f'][i % 4], who: '이웃' })) };
  }

  const NS = 'http://www.w3.org/2000/svg';
  const PLUS = 'M10 4v12M4 10h12';

  /* ---------- 작은 도구 ---------- */

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (a, x, b) => Math.min(b, Math.max(a, x));
  const num = n => n.toLocaleString('ko-KR');
  const pad3 = n => String(n).padStart(3, '0');
  const fmtDate = iso => iso.replaceAll('-', '.');
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  const when = b => (b.reading ? '읽는 중' : fmtDate(b.read)); // 도장에 찍히는 글
  // 읽은 시간을 말로(1시간 20분), 시계로(01:20:05)
  const span = sec => {
    const m = Math.floor(sec / 60), h = Math.floor(m / 60);
    return h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ''}` : m ? `${m}분` : `${Math.max(0, Math.round(sec))}초`;
  };
  const clock = sec => {
    const t = Math.floor(sec), p = n => String(n).padStart(2, '0');
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
  };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const ko = new Intl.Collator('ko');

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v === false || v == null) continue;
      n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids) if (k != null && k !== false) n.append(k);
    return n;
  }

  function icon(d) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'ic');
    s.setAttribute('viewBox', '0 0 20 20');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
    return s;
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function lum(hex) {
    const f = i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5);
  }

  /* ---------- 기록 ---------- */

  // 들일 수 있는 가구. k는 모델 파일 이름이기도 하다. flat: 깔개처럼 밟고 다니는 것, lamp: 불이 켜지는 것
  const CATALOG = [
    { k: 'chairDesk', name: '책상 의자', group: '의자' }, { k: 'chair', name: '나무 의자', group: '의자' },
    { k: 'chairCushion', name: '방석 의자', group: '의자' }, { k: 'chairRounded', name: '둥근 의자', group: '의자' },
    { k: 'loungeChair', name: '안락의자', group: '의자' }, { k: 'loungeChairRelax', name: '기대는 의자', group: '의자' },
    { k: 'loungeSofa', name: '소파', group: '의자' }, { k: 'benchCushion', name: '긴 의자', group: '의자' },
    { k: 'stoolBar', name: '높은 의자', group: '의자' },
    { k: 'sideTable', name: '협탁', group: '탁자와 장' }, { k: 'sideTableDrawers', name: '서랍 협탁', group: '탁자와 장' },
    { k: 'tableCoffee', name: '낮은 탁자', group: '탁자와 장' }, { k: 'tableRound', name: '둥근 탁자', group: '탁자와 장' },
    { k: 'table', name: '탁자', group: '탁자와 장' }, { k: 'cabinetTelevision', name: '낮은 장', group: '탁자와 장' },
    { k: 'lampRoundFloor', name: '스탠드', group: '조명과 식물', lamp: true }, { k: 'lampSquareFloor', name: '네모 스탠드', group: '조명과 식물', lamp: true },
    { k: 'pottedPlant', name: '큰 화분', group: '조명과 식물' }, { k: 'plantSmall1', name: '작은 화분 1', group: '조명과 식물' },
    { k: 'plantSmall2', name: '작은 화분 2', group: '조명과 식물' }, { k: 'plantSmall3', name: '작은 화분 3', group: '조명과 식물' },
    { k: 'rugRectangle', name: '깔개', group: '깔개와 그 밖', flat: true }, { k: 'rugRound', name: '둥근 깔개', group: '깔개와 그 밖', flat: true },
    { k: 'rugSquare', name: '네모 깔개', group: '깔개와 그 밖', flat: true }, { k: 'rugDoormat', name: '작은 깔개', group: '깔개와 그 밖', flat: true },
    { k: 'coatRackStanding', name: '옷걸이', group: '깔개와 그 밖' }, { k: 'trashcan', name: '휴지통', group: '깔개와 그 밖' },
    // 상점 물건(shop). 값은 아직 정하지 않았다. SHOP_OPEN을 끄면 상점 탭이 사라지고 새로 들일 수 없다(이미 놓은 것은 남는다).
    { k: 'loungeSofaLong', name: '긴 소파', group: '의자', shop: true }, { k: 'loungeDesignChair', name: '둥근 안락의자', group: '의자', shop: true },
    { k: 'loungeDesignSofa', name: '둥근 소파', group: '의자', shop: true }, { k: 'loungeSofaOttoman', name: '발 받침', group: '깔개와 그 밖', shop: true }, // 앉는 자리가 아니라서 의자 묶음에서 뺐다
    { k: 'chairModernCushion', name: '모던 의자', group: '의자', shop: true },
    { k: 'tableCoffeeGlass', name: '유리 탁자', group: '탁자와 장', shop: true }, { k: 'tableCoffeeSquare', name: '네모 탁자', group: '탁자와 장', shop: true },
    { k: 'tableCross', name: '엇다리 탁자', group: '탁자와 장', shop: true }, { k: 'bookcaseOpenLow', name: '낮은 장식장', group: '탁자와 장', shop: true },
    { k: 'bookcaseClosedWide', name: '넓은 장', group: '탁자와 장', shop: true }, { k: 'cabinetTelevisionDoors', name: '문 달린 낮은 장', group: '탁자와 장', shop: true },
    { k: 'rugRounded', name: '모서리 둥근 깔개', group: '깔개와 그 밖', flat: true, shop: true },
    { k: 'bear', name: '곰 인형', group: '깔개와 그 밖', shop: true }, { k: 'pillow', name: '쿠션', group: '깔개와 그 밖', shop: true },
    { k: 'pillowBlue', name: '파란 쿠션', group: '깔개와 그 밖', shop: true }, { k: 'speaker', name: '스피커', group: '깔개와 그 밖', shop: true },
    { k: 'cardboardBoxClosed', name: '상자', group: '깔개와 그 밖', shop: true }, { k: 'cardboardBoxOpen', name: '열린 상자', group: '깔개와 그 밖', shop: true },
    { k: 'books', name: '책 더미', group: '깔개와 그 밖', shop: true },
  ];
  const SHOP_OPEN = true; // 공개할 때 상점을 끄려면 false
  // 천을 씌운 가구는 천 색(c)을 고를 수 있다. c가 없으면 처음 색 그대로다.
  const CLOTHS = [
    { key: 'mint', name: '민트', hex: '#6f9483' }, { key: 'red', name: '빨강', hex: '#a8473d' },
    { key: 'blue', name: '파랑', hex: '#4b6a9b' }, { key: 'navy', name: '남색', hex: '#33415f' },
    { key: 'mustard', name: '겨자', hex: '#c19a3e' }, { key: 'pink', name: '분홍', hex: '#c48a92' },
    { key: 'gray', name: '회색', hex: '#7f817f' }, { key: 'cream', name: '크림', hex: '#d8ccb2' },
  ];
  const CLOTH_KINDS = new Set(['benchCushion', 'chairCushion', 'chairModernCushion', 'loungeChair', 'loungeChairRelax', 'loungeDesignChair', 'loungeDesignSofa',
    'loungeSofa', 'loungeSofaLong', 'loungeSofaOttoman', 'pillow', 'pillowBlue', 'stoolBar', 'rugRectangle', 'rugRound', 'rugRounded', 'rugSquare']);
  const KINDS = new Set(CATALOG.map(c => c.k));
  // 예전 저장(종류 없이 이름만 있던 것)의 가구가 어떤 종류였는지
  const OLD_KIND = { rug: 'rugRectangle', lampFloor: 'lampRoundFloor', lounge: 'loungeChair', side: 'sideTable', plantBig: 'pottedPlant', coat: 'coatRackStanding' };
  // 저장된 자리가 쓸 만한지 본다. x, z는 방 가운데에서 잰 미터, r은 90도씩 돌린 횟수.
  const goodAt = a => (a && Number.isFinite(+a.x) && Number.isFinite(+a.z)
    ? { x: Math.round(+a.x * 100) / 100, z: Math.round(+a.z * 100) / 100, r: ((a.r | 0) % 4 + 4) % 4 } : null);

  const fresh = () => ({
    v: 1,
    room: { name: '내 방', paint: 'jade', open: false, avatar: 'female-a', size: 'm', light: 'auto', items: {}, furnished: false },
    cases: [{ id: 'c1', name: '책장 1', sort: 'added' }],
    books: [],
    seq: 0,
    days: {},    // 날마다 읽은 시간(초). '2026-11-30': 1920
    timer: null, // 지금 재는 중인 읽는 시간
    guide: null, // 처음 안내: null(아직 첫 책 전), GUIDE_STEPS 중 하나, 'done'
    opened: false, // 문 밖 마을과 가구 상점이 열렸나(UNLOCK)
    attic: false,  // 2층 다락이 열렸다고 알려 줬나(ATTIC_AT)
    goal: 0,       // 올해 목표 권수(0이면 안 정함)
    wish: [],      // 읽고 싶은 책(아직 안 읽음. 책장이 아니라 책상 옆 더미에)
  });
  // 첫 책을 꽂은 뒤 차례로 알려 주는 것. 'shelf'는 저장하지 않는다(다시 열면 걷기부터)
  const GUIDE_STEPS = ['walk', 'decor', 'read'];
  // 예시 말고 내 책을 이만큼 꽂으면 문 밖 마을(같이 읽기)과 가구 상점이 열린다. 그 전에는 숨겨 둔다.
  const UNLOCK = 3;
  const ATTIC_AT = 20; // 내 책이 이만큼 모이면 2층 다락이 열린다(층집인데 1층만 쓰던 것)

  function normalize(d) {
    const s = fresh();
    if (!d || typeof d !== 'object') return s;
    if (d.room && typeof d.room === 'object') {
      if (typeof d.room.name === 'string' && d.room.name.trim()) s.room.name = d.room.name.trim().slice(0, 20);
      if (PAINTS.some(p => p.id === d.room.paint)) s.room.paint = d.room.paint;
      s.room.open = d.room.open === true;
      if (AVATARS.includes(d.room.avatar)) s.room.avatar = d.room.avatar;
      if (['s', 'm', 'l'].includes(d.room.size)) s.room.size = d.room.size;
      // 예전에 벽 색 "밤"을 골랐으면 늘 밤으로 옮겨 준다
      s.room.light = ['auto', 'day', 'night'].includes(d.room.light) ? d.room.light : d.room.paint === 'night' ? 'night' : 'auto';
      s.room.furnished = d.room.furnished === true;
      if (d.room.items && typeof d.room.items === 'object') {
        Object.entries(d.room.items).slice(0, 80).forEach(([id, it]) => {
          const a = goodAt(it);
          if (!a || !/^[A-Za-z0-9]{1,20}$/.test(id)) return;
          const k = id === 'desk' ? 'desk' : KINDS.has(it.k) ? it.k : OLD_KIND[id];
          if (k) s.room.items[id] = { ...a, k, ...(CLOTH_KINDS.has(k) && CLOTHS.some(c => c.key === it.c) ? { c: it.c } : {}) };
        });
      }
    }
    if (Array.isArray(d.cases)) {
      const seen = new Set();
      const cases = [];
      d.cases.slice(0, 30).forEach((c, i) => {
        if (!c || typeof c.id !== 'string' || !c.id || c.id === 'desk' || seen.has(c.id)) return;
        seen.add(c.id);
        cases.push({
          id: c.id,
          name: (typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `책장 ${i + 1}`).slice(0, 20),
          sort: SORTS.some(x => x[0] === c.sort) ? c.sort : 'added',
          at: goodAt(c.at) || undefined,
        });
      });
      if (cases.length) s.cases = cases;
    }
    const caseIds = new Set(s.cases.map(c => c.id));
    const fill = {};
    const seenBook = new Set();
    let maxN = 0;
    (Array.isArray(d.books) ? d.books : []).forEach((b, i) => {
      if (!b || typeof b.title !== 'string' || !b.title.trim()) return;
      const id = typeof b.id === 'string' && b.id && !seenBook.has(b.id) ? b.id : uid();
      seenBook.add(id);
      let where = caseIds.has(b.where) ? b.where : 'desk';
      if (where !== 'desk') {
        fill[where] = (fill[where] || 0) + 1;
        if (fill[where] > CAP) where = 'desk';
      }
      const pages = Number.isFinite(+b.pages) && +b.pages > 0 ? Math.min(3000, Math.round(+b.pages)) : null;
      const n = Number.isInteger(b.n) && b.n > 0 ? b.n : i + 1;
      maxN = Math.max(maxN, n);
      s.books.push({
        id, n,
        title: b.title.trim().slice(0, 80),
        author: typeof b.author === 'string' ? b.author.trim().slice(0, 60) : '',
        pages,
        read: typeof b.read === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.read) ? b.read : today(),
        color: CLOTH.some(c => c.id === b.color) ? b.color : 'auto',
        memo: typeof b.memo === 'string' ? b.memo.slice(0, 200) : '',
        rating: [1, 2, 3, 4, 5].includes(+b.rating) ? +b.rating : 0, // 별점. 0은 안 매김
        isbn: typeof b.isbn === 'string' && /^(\d{9}[\dXx]|\d{13})$/.test(b.isbn) ? b.isbn : '', // 책 찾기로 고른 책의 번호
        cover: typeof b.cover === 'string' && /^ol:\d{1,12}$/.test(b.cover) ? b.cover : '', // 표지(지금은 Open Library 표지 번호만)
        src: typeof b.src === 'string' && /^[a-z]{1,10}$/.test(b.src) ? b.src : '', // 어디서 찾았나
        reading: b.reading === true, // 아직 읽는 중
        sec: Number.isFinite(+b.sec) && +b.sec > 0 ? Math.min(36e6, Math.round(+b.sec)) : 0, // 읽은 시간(초)
        // 읽은 기록: [날짜, 초]. 책 읽기로 잰 것만 남는다(이 칸이 생기기 전에 잰 시간은 합계 sec에만 있다)
        log: (Array.isArray(b.log) ? b.log : []).filter(x => Array.isArray(x) && /^\d{4}-\d{2}-\d{2}$/.test(x[0]) && +x[1] > 0)
          .slice(-100).map(x => [x[0], Math.min(86400, Math.round(+x[1])), typeof x[2] === 'string' ? x[2].slice(0, 30) : '']), // [날짜, 초, 읽은 곳]
        at: Number.isFinite(+b.at) && +b.at > 0 ? Math.min(3000, Math.round(+b.at)) : null, // 어디까지 읽었나(쪽)
        review: typeof b.review === 'string' ? b.review.slice(0, 2000) : '',
        quotes: (Array.isArray(b.quotes) ? b.quotes : [])
          .filter(q => q && typeof q.text === 'string' && q.text.trim())
          .slice(0, 30)
          .map(q => ({ text: q.text.trim().slice(0, 300), page: Number.isFinite(+q.page) && +q.page > 0 ? Math.round(+q.page) : null })),
        where,
        pos: Number.isFinite(+b.pos) ? +b.pos : i,
        sample: !!b.sample,
      });
    });
    s.seq = Math.max(maxN, Number.isInteger(d.seq) ? d.seq : 0);
    // 처음 안내를 어디까지 봤나. 예전 저장에 책이 있으면 이미 쓰던 사람이라 안내를 띄우지 않는다
    s.guide = GUIDE_STEPS.includes(d.guide) || d.guide === 'done' ? d.guide : s.books.length ? 'done' : null;
    // 예전 저장(안내 칸이 없던 때)에 책이 있으면 이미 쓰던 사람이라 처음부터 열어 둔다
    s.goal = Number.isInteger(+d.goal) && +d.goal > 0 && +d.goal <= 1000 ? +d.goal : 0;
    s.wish = (Array.isArray(d.wish) ? d.wish : []).filter(w => w && typeof w.title === 'string' && w.title.trim()).slice(0, 300).map(w => ({
      id: typeof w.id === 'string' && w.id ? w.id.slice(0, 40) : uid(), title: w.title.trim().slice(0, 80), author: typeof w.author === 'string' ? w.author.slice(0, 60) : '',
      pages: +w.pages > 0 ? Math.min(3000, Math.round(+w.pages)) : null, isbn: typeof w.isbn === 'string' && /^(\d{9}[\dXx]|\d{13})$/.test(w.isbn) ? w.isbn : '',
      cover: typeof w.cover === 'string' && /^ol:\d{1,12}$/.test(w.cover) ? w.cover : '', from: typeof w.from === 'string' ? w.from.slice(0, 30) : '',
      added: /^\d{4}-\d{2}-\d{2}$/.test(w.added) ? w.added : today(),
    }));
    s.opened = d.opened === true || s.books.filter(b => !b.sample).length >= UNLOCK || (d.guide === undefined && s.books.length > 0);
    s.attic = d.attic === true;
    if (d.days && typeof d.days === 'object') {
      Object.entries(d.days).slice(-800).forEach(([k, v]) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(+v) && +v > 0) s.days[k] = Math.round(+v);
      });
    }
    // 재던 시간은 멈춘 채로 이어 받는다
    if (d.timer && Number.isFinite(+d.timer.acc) && s.books.some(b => b.id === d.timer.id)) {
      s.timer = { id: d.timer.id, acc: Math.max(0, Math.round(+d.timer.acc)), t0: null, place: typeof d.timer.place === 'string' ? d.timer.place.slice(0, 30) : '' };
    }
    return s;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { /* 저장소를 못 쓰는 브라우저. 빈 방으로 시작한다. */ }
    return fresh();
  }

  let saveOk = true;
  function save() {
    if (visiting) return; // 남의 집은 저장하지 않는다
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveOk = true; }
    catch (e) { saveOk = false; }
  }

  let state = load();
  let home = state;     // 내 집. 구경 중에도 그대로 둔다
  let visiting = null;  // 구경 중인 이웃
  let inTown = false;   // 문 밖 마을에 나와 있다
  let lastPos = state.books.reduce((m, b) => Math.max(m, b.pos), 0);
  const nextPos = () => (lastPos = Math.max(Date.now(), lastPos + 1));

  const count = where => state.books.reduce((n, b) => n + (b.where === where), 0);
  const firstFree = () => { const c = state.cases.find(c => count(c.id) < CAP); return c ? c.id : null; };
  const placeName = where => where === 'desk' ? '책상' : (state.cases.find(c => c.id === where) || {}).name || '책장';
  const inPlace = where => state.books.filter(b => b.where === where).sort((a, b) => a.pos - b.pos);

  function sorted(list, mode) {
    const a = [...list];
    if (mode === 'color') a.sort((x, y) => spec(x).clothIdx - spec(y).clothIdx || x.pos - y.pos);
    else if (mode === 'height') a.sort((x, y) => spec(y).ht - spec(x).ht || x.pos - y.pos);
    else if (mode === 'author') a.sort((x, y) => ko.compare(x.author, y.author) || ko.compare(x.title, y.title));
    else if (mode === 'title') a.sort((x, y) => ko.compare(x.title, y.title));
    else if (mode === 'rating') a.sort((x, y) => (y.rating || 0) - (x.rating || 0) || x.pos - y.pos); // 별이 많은 책부터, 안 매긴 책은 뒤로
    return a;
  }

  function shown(where) {
    if (where === 'desk') return inPlace('desk');
    const c = state.cases.find(c => c.id === where);
    return sorted(inPlace(where), c ? c.sort : 'added');
  }

  /* 책 한 권이 어떻게 그려질지. 제목과 지은이에서 정해지니 언제 그려도 같다. */
  function spec(b) {
    const h = hash(b.title + '|' + (b.author || ''));
    const cloth = b.color && b.color !== 'auto' ? CLOTH.find(c => c.id === b.color) || CLOTH[0] : CLOTH[h % CLOTH.length];
    const pages = b.pages || 280;
    const size = (h >>> 4) % 5;
    return {
      c: cloth.c,
      clothIdx: CLOTH.indexOf(cloth),
      ink: lum(cloth.c) > 0.28 ? '#26221d' : '#f6ead0',
      w: +clamp(3.3, 2.5 + pages / 165, 7.4).toFixed(2),
      ht: [80, 85, 89, 93, 97][size],
      variant: (h >>> 8) % 4,
      serif: (h >>> 12) % 5 < 3,
      band: BANDS[(+String(b.read).slice(0, 4) || 0) % BANDS.length],
      th: Math.round(clamp(15, 10 + pages / 28, 30)),
      len: 112 + size * 9,
      dx: ((h >>> 16) % 13) - 6,
    };
  }

  const paintVars = s => `--c:${s.c};--ink-c:${s.ink};--w:${s.w};--ht:${s.ht};--band:${s.band};--th:${s.th};--len:${s.len};--dx:${s.dx}`;

  /* ---------- 방(3D)과 이어지는 부분 ---------- */

  const app = $('#app');
  let focus = null; // 가까이 보고 있는 자리: 책장 id, 'desk', 또는 null

  const zoneIds = () => [...state.cases.map(c => c.id), 'desk'];

  function zoneTab(id, name, meta) {
    return el('button', { type: 'button', 'data-go': id }, name, el('span', null, meta));
  }

  function markZone() {
    $$('#zones button').forEach(b => b.setAttribute('aria-current', String(b.dataset.go === focus)));
  }

  function renderFocusBar() {
    if (focus && !zoneIds().includes(focus)) focus = null;
    $('#focusbar').hidden = !focus;
    app.classList.toggle('is-focus', !!focus);
    if (!focus) return;
    const isDesk = focus === 'desk';
    const n = count(focus);
    $('#focus-name').textContent = placeName(focus);
    $('#focus-count').textContent = isDesk ? `${n}권` : `${n}/${CAP}`;
    $('#focus-full').hidden = isDesk || n < CAP;
    $('#focus-sort-wrap').hidden = isDesk;
    if (!isDesk) $('#focus-sort').value = state.cases.find(c => c.id === focus).sort;
    const add = $('#focus-add');
    add.textContent = isDesk ? '책상에 올리기' : '여기에 꽂기';
    add.disabled = !isDesk && n >= CAP;
    add.hidden = !!visiting;
    $('#focus-zoom').hidden = isDesk;
    if (visiting) $('#focus-sort-wrap').hidden = true;
    // 책상은 책이 누워 쌓여 제목이 안 보이니 목록을 먼저 보여 준다. 누르면 그 책이 열린다
    const list = $('#desk-list');
    const books = isDesk ? shown('desk') : [];
    list.hidden = !books.length;
    $('#focusbar').classList.toggle('has-list', !!books.length);
    list.replaceChildren(...books.map(b => el('li', null,
      el('button', { type: 'button', 'data-book': b.id },
        el('b', null, b.title),
        el('span', null, [b.author, b.reading ? (b.at && b.pages ? `읽는 중 ${b.at}/${b.pages}쪽` : '읽는 중') : ''].filter(Boolean).join(' · '))))));
  }
  $('#desk-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-book]');
    if (btn) openPages(btn.dataset.book);
  });

  function render(fresh) {
    $('#room-name').textContent = inTown ? '마을' : visiting ? visiting.name : state.room.name;
    $('.idcard__count').hidden = inTown;
    document.documentElement.classList.toggle('is-town', inTown);
    $('#townbar').hidden = !inTown;
    // 위 한 줄: 내 방에서 올해 목표를 정했으면 "올해 19/24권", 아니면 "읽은 책 N권". 연속으로 읽은 날이 있으면 뒤에
    const mineTop = !visiting && !inTown, gl = mineTop ? goalNow() : null;
    $('#count-label').textContent = gl ? '올해' : '읽은 책';
    $('#count-books').textContent = num(gl ? gl.got : state.books.filter(b => !b.reading).length); // 읽는 중인 책은 세지 않는다
    $('#count-goal').textContent = gl ? `/${num(gl.n)}` : '';
    const streak = mineTop ? streakNow(readDays(home)) : 0;
    $('#count-streak').textContent = streak ? ` · ${streak}일째` : '';
    document.documentElement.classList.toggle('is-visit', !!visiting);
    if (!home.opened && !visiting && home.books.filter(b => !b.sample).length >= UNLOCK) unlock();
    if (!home.attic && !visiting && myBooks() >= ATTIC_AT) { // 내 책이 ATTIC_AT권: 2층 다락이 열린다
      home.attic = true;
      saveHome();
      setTimeout(() => slip({ text: `책이 ${ATTIC_AT}권 모였어. 2층 다락이 열렸어. 방 왼쪽 벽의 계단 문으로 올라가 봐.`, act: { label: '올라가기', run: goAttic } }), 4400);
    }
    document.documentElement.classList.toggle('is-locked', !isOpen());
    $('#visit').hidden = !visiting || inTown;
    $('#visit-text').textContent = visiting && visiting.mine ? '내 집 2층 다락이야. 별 다섯 개를 준 책이 모여 있어. 꾸미기와 책 고치기는 1층에서 해.' : '남의 집을 구경하는 중이야. 고칠 수는 없어. 예시 이웃이야.';
    $('#visit-home').textContent = visiting && visiting.mine ? '1층으로' : '내 집으로';
    const pages = state.books.reduce((s, b) => s + (b.reading ? 0 : b.pages || 0), 0);
    $('#count-pages').textContent = pages ? ` · ${num(pages)}쪽` : '';

    const samples = state.books.filter(b => b.sample).length;
    const notice = $('#notice');
    const parts = [];
    if (!saveOk) parts.push('이 브라우저에서는 저장이 안 돼. 창을 닫으면 기록이 사라져.');
    notice.hidden = !parts.length || inTown;
    $('#notice-text').textContent = parts.join(' ');
    $('[data-act="clear-sample"]', notice).hidden = true;
    // 예시 책 안내는 기록 창 안에
    $('#log-sample').hidden = !samples || !!visiting;
    $('#log-sample-text').textContent = `예시 책 ${samples}권이 들어 있어. 쪽수, 읽은 날, 별점은 예시로 넣은 값이야.`;

    $('#zones').replaceChildren(
      ...state.cases.map(c => zoneTab(c.id, c.name, `${count(c.id)}/${CAP}`)),
      zoneTab('desk', '책상', String(count('desk'))));
    $('#empty').hidden = state.books.length > 0 || !!visiting || inTown;
    markZone();
    renderFocusBar();
    applyGuide();
    if (window.Room3D) window.Room3D.sync(fresh || new Map());
  }

  // 그 자리 앞으로 가서 가까이 본다. null이면 다시 돌아다닌다.
  function goZone(id) {
    if (window.Room3D) window.Room3D.focus(id);
  }

  function stepZone(dir) {
    const ids = zoneIds();
    const i = ids.indexOf(focus);
    goZone(ids[(i + dir + ids.length) % ids.length]);
  }

  function applyPaint() {
    const p = PAINTS.find(p => p.id === state.room.paint) || PAINTS[0];
    document.documentElement.style.setProperty('--h', p.h);
  }

  function setHint() {
    const third = !window.Room3D || window.Room3D.view === '3p';
    $('#view-label').textContent = third ? '1인칭으로' : '3인칭으로';
    document.documentElement.classList.toggle('is-1p', !third);
    $('#decor-view-label').textContent = third ? '1인칭으로 보기' : '3인칭으로 보기';
    const how = matchMedia('(pointer: coarse)').matches ? '왼쪽 손잡이로' : 'W A S D로';
    $('#walk-hint').textContent = inTown ? `바닥을 누르거나 ${how} 걸어 다녀. 집 문으로 걸어가면 들어가.`
      : third ? `바닥을 누르거나 ${how} 걸어 다녀. 책장을 누르면 가까이 ${isOpen() ? '보이고, 문으로 가면 밖이야.' : '보여.'}`
      : `끌거나 화살표로 둘러보고 ${how} 걸어 다녀. 책장을 누르면 가까이 보여.`;
  }
  document.addEventListener('room:view', setHint);
  document.addEventListener('room:near', e => {
    $('#actbtn').hidden = !e.detail;
    if (e.detail) $('#act-label').textContent = e.detail;
  });
  // 가구에 처음 손을 대는 순간, 처음 배치를 저장된 목록으로 옮긴다. 그래야 빼거나 더할 수 있다.
  function settle() {
    if (!window.Room3D) return;
    // 책장도 지금 서 있는 자리에 붙박아 둔다(다른 가구를 옮겨도 제자리에 있게)
    const spots = window.Room3D.spots();
    state.cases.forEach(c => { if (!c.at && spots[c.id]) c.at = spots[c.id]; });
    if (state.room.furnished) return;
    state.room.items = window.Room3D.items();
    state.room.furnished = true;
  }

  document.addEventListener('room:place', e => {
    if (visiting) return;
    const { id, at } = e.detail;
    if (id.startsWith('case:')) {
      const c = state.cases.find(c => c.id === id.slice(5));
      if (!c) return;
      settle();
      c.at = at;
    } else {
      settle();
      const k = e.detail.k || (state.room.items[id] || {}).k || (id === 'desk' ? 'desk' : null);
      if (!k) return;
      if (!state.room.items[id] && Object.keys(state.room.items).length >= 60) { slip({ text: '가구는 60개까지 들일 수 있어.' }); return; }
      const old = state.room.items[id];
      state.room.items[id] = { ...at, k, ...(old && old.c ? { c: old.c } : {}) }; // 옮겨도 천 색은 그대로
    }
    save();
    render();
  });
  document.addEventListener('room:remove', e => {
    if (visiting) return;
    settle();
    delete state.room.items[e.detail.id];
    save();
    render();
  });
  document.addEventListener('room:edit', e => {
    const d = e.detail;
    document.documentElement.classList.toggle('is-edit', !!d.on);
    $('#editbar').hidden = !d.on;
    if (!d.on) return;
    const text = $('#edit-text');
    text.textContent = d.bad || (d.name ? `${d.name}: 끌어서 옮기거나 놓을 자리를 눌러.` : '옮길 가구를 끌거나 눌러.');
    text.classList.toggle('is-bad', !!d.bad);
    $('[data-act="rotate"]').disabled = !d.name;
    renderCloth();
    $('[data-act="remove"]').disabled = !d.name;
  });
  // 꾸미기에서 고른 가구가 천을 씌운 것이면 천 색 견본을 보여 준다
  function renderCloth() {
    const box = $('#edit-cloth');
    const id = window.Room3D ? window.Room3D.picked : null;
    const it = id ? state.room.items[id] || window.Room3D.items()[id] : null; // 방금 들인 가구는 3D에 아직 안 그려졌을 수 있다
    const on = !!(it && CLOTH_KINDS.has(it.k)) && !visiting;
    box.hidden = !on;
    $('#editbar').classList.toggle('has-cloth', on);
    if (!on) return;
    const sw = (key, name, hex) => el('button', { type: 'button', class: 'cloth' + (hex ? '' : ' cloth--base'), 'data-cloth': key, title: name, 'aria-label': name,
      'aria-pressed': String((it.c || '') === key), style: hex ? `--c:${hex}` : null });
    box.replaceChildren(el('span', null, '천 색'), sw('', '처음 색'), ...CLOTHS.map(c => sw(c.key, c.name, c.hex)));
  }
  $('#edit-cloth').addEventListener('click', e => {
    const b = e.target.closest('[data-cloth]');
    const id = window.Room3D && window.Room3D.picked;
    if (!b || !id || visiting) return;
    settle();
    const it = state.room.items[id];
    if (!it) return;
    if (b.dataset.cloth) it.c = b.dataset.cloth; else delete it.c;
    save();
    render();
    renderCloth();
  });
  document.addEventListener('room:zoom', e => {
    $('#focus-zoom').textContent = e.detail > 1.01 ? '전체 보기' : '가까이 보기';
  });
  document.addEventListener('room:focus', e => {
    focus = e.detail;
    markZone();
    renderFocusBar();
  });
  document.addEventListener('room:pick', e => {
    if (e.detail.kind === 'book') openPages(e.detail.id);
    else if (e.detail.kind === 'more') addCase();
    else if (e.detail.kind === 'door') {
      if (state.floor && state.floor.n > 1) { goFloor(1); return; } // 도서관 위층의 문은 계단: 1층으로 내려간다(밖으로는 1층에서만)
      if (state.attic) { enterHouse(home, null); slip({ text: '1층으로 내려왔어.' }); return; } // 다락의 문은 계단
      if (isOpen()) goTown(); else lockedDoor();
    }
    else if (e.detail.kind === 'search') openSrch();
    else if (e.detail.kind === 'lift') openLift();
    else if (e.detail.kind === 'attic') goAttic(); // 내 방 왼쪽 벽의 계단 문
    else if (e.detail.kind === 'log') ACTS.log(); // 책상의 탁상 달력, 읽고 싶은 책 더미
    else if (e.detail.kind === 'read') { // 소파 앞의 "책 읽기": 멈춰 둔 책이 있으면 이어 읽고, 없으면 고르는 창
      const t = home.timer;
      if (t && timerBook()) { if (!t.t0) pauseRead(); else sit(true); }
      else openRead();
    }
    else if (e.detail.kind === 'house') enterById(e.detail.id);
    else if (e.detail.kind === 'board') $('#dlg-board').showModal();
  });

  /* ---------- 처음 안내 ----------
     책이 한 권도 없으면 "그 책 꽂기" 하나만 보인다. 첫 책을 꽂으면 책장 앞에서 꽂히는 걸 보여 주고,
     걷기, 꾸미기, 책 읽기를 하나씩 알려 준다. 버튼은 알려 줄 때 하나씩 나온다.
     이미 책이 있는 방(guide 'done')에는 아무것도 바뀌지 않는다. */

  let guideStep = null;  // 'shelf': 첫 책이 꽂힌 책장 앞. 저장하지 않는다
  let coachHold = false; // 책이 꽂히는 동안은 안내를 띄우지 않는다
  let shelfText = '';
  let walkTimer = null;
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  const narrowNow = () => matchMedia('(max-width: 720px)').matches;

  function guideNow() {
    if (visiting || inTown || home.guide === 'done') return null;
    if (!home.books.length) return 'first';
    if (guideStep === 'shelf') return 'shelf';
    return GUIDE_STEPS.includes(home.guide) ? home.guide : 'walk';
  }

  function applyGuide() {
    const g = guideNow();
    const root = document.documentElement;
    if (g) root.dataset.guide = g; else delete root.dataset.guide;
    // 빈 방 카드: 처음 온 사람에게는 물음 하나, 버튼 하나
    const first = g === 'first';
    $('#empty').classList.toggle('is-first', first);
    $('#empty-lead').hidden = !first;
    $('#empty-ask').hidden = !first;
    $('#empty-text').hidden = first;
    $('#empty-add').textContent = first ? '그 책 꽂기' : '책 꽂기';
    $('#empty-sample').textContent = first ? '예시 책으로 먼저 둘러보기' : `예시 ${SAMPLE.length}권으로 채워 보기`;

    const coach = $('#coach');
    const step = g && g !== 'first' && !coachHold ? g : null;
    const was = coach.dataset.step || '';
    coach.hidden = !step;
    coach.dataset.step = step || '';
    $$('.is-cue').forEach(b => b.classList.remove('is-cue'));
    if (step !== 'walk') stopWalkWatch();
    if (!step) return;
    const T = {
      shelf: ['', shelfText, '방 둘러보기'],
      walk: ['1/3 걷기', coarse() ? '왼쪽 아래 손잡이를 끌어서 걸어 봐. 바닥을 눌러도 거기로 걸어가.' : '바닥을 누르거나 W A S D로 걸어 봐.', '다음'],
      decor: ['2/3 꾸미기', `${narrowNow() ? '아래' : '오른쪽 위'} 꾸미기에서 벽 색, 빛, 방 크기를 바꾸고 가구를 옮길 수 있어.`, '다음'],
      read: ['3/3 책 읽기', '읽을 땐 책 읽기를 눌러. 소파에 앉아서 읽는 시간을 재 줘.', '다 봤어'],
    }[step];
    $('#coach-step').textContent = T[0];
    $('#coach-text').textContent = T[1];
    $('#coach-next').textContent = T[2];
    if (step === 'decor') $('.actions [data-act="decor"]').classList.add('is-cue');
    if (step === 'read') $('.sidebtns [data-act="read"]').classList.add('is-cue');
    if (step === 'walk') startWalkWatch();
    if (step !== was && narrowNow()) hideSlip(); // 휴대폰에서는 쪽지와 안내가 같은 곳에 떠서 겹친다
  }

  // 첫 책이 꽂히는 순간: 책장 맨 윗단 왼쪽을 당겨 보고, 카메라가 닿은 뒤에 책이 들어온다
  function landFirst(b) {
    guideStep = 'shelf';
    home.guide = 'walk'; // 다시 열면 걷기부터
    shelfText = b.where === 'desk'
      ? '첫 책을 책상에 올려 뒀어. 다 읽었다고 누르면 책장에 꽂혀.'
      : '첫 책이 꽂혔어. 다 읽을 때마다 여기 한 권씩 늘어나. 책등을 누르면 느낀 점과 좋아하는 문구를 적을 수 있어.';
    save();
    coachHold = true;
    render(new Map([[b.id, 1150]]));
    if (window.Room3D) window.Room3D.focus(b.where, true);
    setTimeout(() => announce(b, false), 1300);
    setTimeout(() => { coachHold = false; applyGuide(); }, 3400);
  }

  function guideNext() {
    const g = guideNow();
    if (g === 'shelf') { guideStep = null; goZone(null); }
    else if (g === 'walk') home.guide = 'decor';
    else if (g === 'decor') home.guide = 'read';
    else if (g === 'read') { endGuide(true); return; }
    else return;
    save();
    applyGuide();
  }

  function endGuide(tell) {
    guideStep = null;
    coachHold = false;
    home.guide = 'done';
    save();
    applyGuide();
    if (tell) slip({ text: isOpen() ? '이제 버튼이 다 나왔어. 기록에서 지금까지 읽은 걸 한눈에 볼 수 있어.'
      : `이제 버튼이 다 나왔어. 책이 ${UNLOCK}권 모이면 문 밖 마을과 가구 상점도 열려.` });
  }

  /* ---------- 나중에 열리는 것: 문 밖 마을(같이 읽기), 가구 상점 ---------- */

  const myBooks = () => home.books.filter(b => !b.sample).length;
  // 예시 책이 꽂혀 있는 동안에도 열어 둔다(둘러보는 중이니까). 예시를 치우면 다시 닫힌다.
  const isOpen = () => home.opened || home.books.length >= UNLOCK;
  function unlock() {
    home.opened = true;
    saveHome();
    setHint();
    // 방금 꽂은 책의 쪽지(3.8초)가 지나간 뒤에
    setTimeout(() => slip({ text: `책이 ${UNLOCK}권 모였어. 이제 문 밖 마을에 나가 이웃 서재를 구경할 수 있고, 가구 들이기에 상점도 열렸어.`, act: { label: '밖으로', run: goTown } }), 4200);
  }
  function lockedDoor() {
    slip({ text: `문 밖에는 마을이 있어. 책을 ${UNLOCK}권 꽂으면 열려. 지금 ${myBooks()}권.` });
  }

  // 걷기: 실제로 조금 걸으면 다음으로 넘어간다
  function startWalkWatch() {
    if (walkTimer || !window.Room3D || !window.Room3D.peek) return;
    let from = null;
    walkTimer = setInterval(() => {
      if (!$('#view').dataset.ready) return;
      const p = window.Room3D.peek().me;
      if (!from) { from = p; return; }
      if (Math.hypot(p[0] - from[0], p[1] - from[1]) < 1.2) return;
      stopWalkWatch();
      setTimeout(() => { if (guideNow() === 'walk') guideNext(); }, 700);
    }, 300);
  }
  function stopWalkWatch() { clearInterval(walkTimer); walkTimer = null; }

  /* ---------- 쪽지(알림) ---------- */

  let slipTimer;
  function hideSlip() {
    const s = $('#slip');
    s.classList.remove('is-on');
    s.inert = true;
  }
  function slip({ no, band, text, date, act }) {
    const s = $('#slip');
    $('#slip-no').textContent = no || '';
    s.style.setProperty('--band', band || 'transparent');
    $('#slip-text').textContent = text;
    const st = $('#slip-stamp');
    st.textContent = date || '';
    st.classList.remove('is-hit');
    void st.offsetWidth;
    if (date) st.classList.add('is-hit');
    const a = $('#slip-act');
    a.hidden = !act;
    a.onclick = null;
    if (act) { a.textContent = act.label; a.onclick = () => { hideSlip(); act.run(); }; }
    s.inert = false;
    s.classList.add('is-on');
    clearTimeout(slipTimer);
    slipTimer = setTimeout(hideSlip, act ? 8000 : 3800);
  }

  function announce(b, fellToDesk) {
    const s = spec(b);
    slip({
      no: pad3(b.n),
      band: s.band,
      text: fellToDesk ? `책장이 꽉 차서 ${b.title}, 책상에 올려 뒀어.`
        : b.where === 'desk' ? `${b.title}, 책상에 올려 뒀어.`
        : `${b.title}, ${placeName(b.where)}에 꽂았어.`,
      date: when(b),
      act: fellToDesk ? { label: '책장 더 놓기', run: addCase } : null,
    });
  }

  /* ---------- 되묻기 ---------- */

  function ask(title, text, okLabel, only) {
    return new Promise(resolve => {
      const d = $('#dlg-ask');
      $('#ask-h').textContent = title;
      $('#ask-text').textContent = text;
      $('#ask-ok').textContent = okLabel;
      $('button[value="no"]', d).hidden = !!only;
      d.returnValue = '';
      d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true });
      d.showModal();
    });
  }

  /* ---------- 책 꽂기, 고치기 ---------- */

  const dlgBook = $('#dlg-book');
  const form = $('#book-form');
  const F = name => form.elements.namedItem(name);
  let editing = null;

  function buildSwatches() {
    const box = $('#sw-cloth');
    box.append(el('label', { class: 'sw--auto' }, el('input', { type: 'radio', name: 'color', value: 'auto' }), el('i', null, '알아서')));
    CLOTH.forEach(c => {
      const chip = el('i');
      chip.style.setProperty('--c', c.c);
      box.append(el('label', { title: c.name }, el('input', { type: 'radio', name: 'color', value: c.id, 'aria-label': c.name }), chip));
    });
  }

  function fillWhere(current) {
    const sel = F('where');
    sel.replaceChildren();
    state.cases.forEach(c => {
      const n = count(c.id);
      const o = el('option', { value: c.id }, `${c.name} (${n}/${CAP})${n >= CAP ? ' 꽉 참' : ''}`);
      o.disabled = n >= CAP && c.id !== current;
      sel.append(o);
    });
    sel.append(el('option', { value: 'desk' }, `책상 (${count('desk')}권)`));
  }

  function setTitleError(on) {
    $('#err-title').hidden = !on;
    if (on) F('title').setAttribute('aria-invalid', 'true');
    else F('title').removeAttribute('aria-invalid');
  }

  function updatePreview() {
    const d = {
      title: F('title').value.trim() || '제목',
      author: F('author').value.trim(),
      pages: parseInt(F('pages').value, 10) || null,
      read: F('read').value || today(),
      color: F('color').value || 'auto',
    };
    const s = spec(d);
    const sp = $('#pv-spine');
    sp.className = `spine spine--preview spine--v${s.variant}${s.serif ? ' spine--serif' : ''}`;
    sp.style.cssText = paintVars(s);
    $('#pv-title').textContent = d.title;
    const n = editing ? editing.n : state.seq + 1;
    $('#pv-no').textContent = pad3(n);
    $('#pv-stamp').textContent = F('reading').checked ? '읽는 중' : fmtDate(d.read);
    $('#pv-order').textContent = `${num(n)}번째 책`;
    // 찾아서 고른 책(또는 고치는 책)에 표지가 있으면 책장 그림 대신 표지를 크게
    const tt = F('title').value.trim();
    const cv = picked && picked.title === tt ? picked.cover : editing && editing.title === tt ? editing.cover : '';
    const url = coverUrl(cv, 'L'), fig = $('#pv-cover'), img = $('#pv-cover-img'), pv = fig.closest('.preview');
    if (!url) { fig.hidden = true; pv.classList.remove('has-cover'); img.removeAttribute('src'); }
    else if (img.getAttribute('src') !== url) {
      fig.hidden = true;
      img.onload = () => { fig.hidden = false; pv.classList.add('has-cover'); };
      img.onerror = () => { fig.hidden = true; pv.classList.remove('has-cover'); };
      img.src = url;
    }
  }

  /* ---------- 별점 ---------- */
  const STAR = 'M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z';
  function starSvg(on) {
    const s = icon(STAR);
    s.setAttribute('class', on ? 'star is-on' : 'star');
    return s;
  }
  // 별 다섯 개 줄. pick을 주면 눌러서 매길 수 있고(같은 별을 다시 누르면 지워진다), 안 주면 보기만 한다.
  function starRow(value, name, pick) {
    if (!pick) {
      const row = el('span', { class: 'stars stars--ro', role: 'img', 'aria-label': value ? `별 ${value}개` : '별점 없음' });
      for (let k = 1; k <= 5; k++) row.append(starSvg(k <= value));
      return row;
    }
    let cur = value;
    const row = el('span', { class: 'stars', role: 'radiogroup', 'aria-label': '별점' });
    const labels = [];
    const paint = () => labels.forEach((l, i) => {
      l.classList.toggle('is-on', i < cur);
      l.firstChild.checked = i + 1 === cur;
    });
    for (let k = 1; k <= 5; k++) {
      const input = el('input', { type: 'radio', name, value: String(k), 'aria-label': `별 ${k}개` });
      input.addEventListener('click', () => {
        cur = cur === k ? 0 : k;
        paint();
        pick(cur);
      });
      const l = el('label', null, input, starSvg(false));
      labels.push(l);
      row.append(l);
    }
    paint();
    return row;
  }
  let formRating = 0; // 책 꽂기 창에서 고른 별점

  function openBook(id, where, asReading) {
    if (visiting) return;
    editing = id ? state.books.find(b => b.id === id) || null : null;
    const b = editing;
    const first = !b && guideNow() === 'first'; // 첫 책: 꽂히는 걸 바로 보여 주려고 한 권만, 둘 곳은 묻지 않는다
    $('#book-h').textContent = b ? '책 고치기' : first ? '첫 책 꽂기' : '책 꽂기';
    $('#book-ok').textContent = b ? '고친 대로 두기' : '꽂기';
    $('#book-again').hidden = !!b || first;
    F('where').closest('.f').hidden = first;
    $('#book-edit-tools').hidden = !b;
    $('#book-status').textContent = '';
    resetFind();

    fillWhere(b ? b.where : null);
    F('title').value = b ? b.title : '';
    F('author').value = b ? b.author : '';
    F('pages').value = b && b.pages ? b.pages : '';
    F('read').value = b ? b.read : today();
    F('read').max = today();
    F('reading').checked = b ? !!b.reading : !!asReading;
    F('read').disabled = F('reading').checked;
    F('color').value = b ? b.color : 'auto';
    F('memo').value = b ? b.memo : '';
    formRating = b ? b.rating || 0 : 0;
    $('#book-stars').replaceChildren(starRow(formRating, 'rating', v => { formRating = v; }));
    const free = firstFree();
    F('where').value = b ? b.where : (where === 'desk' || (where && count(where) < CAP) ? where : free || 'desk');

    const hint = $('#hint-where');
    hint.hidden = !!b || !!free;
    hint.textContent = '책장이 다 찼어. 책상에 올려 두거나, 꾸미기에서 책장을 하나 더 놓을 수 있어.';

    if (b) {
      const list = shown(b.where);
      const i = list.findIndex(x => x.id === b.id);
      $('#book-prev').disabled = i <= 0;
      $('#book-next').disabled = i >= list.length - 1;
      const move = $('#book-move');
      if (b.where === 'desk') { move.textContent = free ? '책장에 꽂기' : '빈 책장이 없어'; move.disabled = !free; }
      else { move.textContent = '책상으로 빼기'; move.disabled = false; }
    }

    setTitleError(false);
    updatePreview();
    if (!dlgBook.open) dlgBook.showModal();
    if (!b) F('title').focus();
  }

  function stepBook(dir) {
    if (!editing) return;
    const list = shown(editing.where);
    const next = list[list.findIndex(x => x.id === editing.id) + dir];
    if (next) openBook(next.id);
  }

  /* ---------- 책 찾기 ---------- */
  // 책 정보를 받아 오는 곳. 지금은 Open Library다(열쇠 없이 되지만 한국 책은 적다).
  // 자료처를 바꿀 때는 이 함수만 바꾸면 된다. 돌려주는 모양: { title, author, pages, year, isbn, src }
  // 표지: 그림을 복사해 두지 않고 Open Library 주소를 그대로 불러온다(약관: research/2026-12-01 책 표지 약관.md).
  // 표지 번호(ol:123)로 부른다. 번호가 없고 Open Library에서 찾은 ISBN만 있으면 ISBN으로 한 번 불러 본다(없으면 404).
  const coverUrl = (c, size = 'M') => (/^ol:\d+$/.test(c || '') ? `https://covers.openlibrary.org/b/id/${c.slice(3)}-${size}.jpg` : '');
  function renderCover(b) {
    const fig = $('#pg-cover'), img = $('#pg-cover-img'), alt = $('#pg-cover-alt');
    const url = coverUrl(b.cover) || (b.isbn && b.src === 'ol' ? `https://covers.openlibrary.org/b/isbn/${b.isbn}-M.jpg?default=false` : '');
    const s = spec(b);
    // 표지가 없거나 못 불러오면 제목과 색으로 그린 표지
    alt.hidden = false;
    alt.style.setProperty('--c', s.c);
    alt.style.setProperty('--ink-c', s.ink);
    $('#pg-cover-alt-t').textContent = b.title;
    fig.hidden = true;
    img.onload = null; img.onerror = null;
    img.removeAttribute('src');
    if (!url) return;
    img.onload = () => { if (img.naturalWidth > 2) { fig.hidden = false; alt.hidden = true; } };
    img.onerror = () => { fig.hidden = true; alt.hidden = false; };
    img.src = url;
  }

  async function searchBooks(q) {
    const url = 'https://openlibrary.org/search.json?limit=8&fields='
      + encodeURIComponent('title,author_name,number_of_pages_median,isbn,first_publish_year,cover_i') + '&q=' + encodeURIComponent(q);
    const ctl = new AbortController();
    const off = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      return (Array.isArray(j.docs) ? j.docs : []).map(d => {
        const isbns = Array.isArray(d.isbn) ? d.isbn.map(String) : [];
        return {
          title: String(d.title || '').trim().slice(0, 80),
          author: (Array.isArray(d.author_name) ? d.author_name : []).slice(0, 2).join(', ').slice(0, 60),
          pages: d.number_of_pages_median > 0 ? Math.min(3000, Math.round(d.number_of_pages_median)) : null,
          year: Number.isInteger(d.first_publish_year) ? d.first_publish_year : null,
          isbn: isbns.find(x => /^\d{13}$/.test(x)) || isbns.find(x => /^\d{9}[\dXx]$/.test(x)) || '',
          cover: Number.isInteger(d.cover_i) && d.cover_i > 0 ? `ol:${d.cover_i}` : '', // Open Library 표지 번호
          src: 'ol',
        };
      }).filter(x => x.title);
    } finally { clearTimeout(off); }
  }

  let picked = null;   // 찾아서 고른 책(제목을 손으로 바꾸면 버린다)
  let findSeq = 0;
  function resetFind() {
    picked = null;
    findSeq++;
    $('#find-q').value = '';
    $('#find-list').hidden = true;
    $('#find-list').replaceChildren();
    $('#find-go').disabled = false;
  }
  async function runFind() {
    const q = $('#find-q').value.trim();
    const list = $('#find-list');
    if (q.length < 2) { list.hidden = false; list.replaceChildren(el('li', { class: 'find__msg' }, '두 글자 넘게 적어 줘.')); return; }
    const my = ++findSeq;
    $('#find-go').disabled = true;
    list.hidden = false;
    list.replaceChildren(el('li', { class: 'find__msg' }, '찾는 중이야.'));
    let found = null;
    try { found = await searchBooks(q); } catch (e) { found = null; }
    if (my !== findSeq) return; // 그사이 창을 닫았거나 다시 찾았다
    $('#find-go').disabled = false;
    if (!found) { list.replaceChildren(el('li', { class: 'find__msg' }, '지금은 찾을 수 없어. 아래에 직접 적어도 돼.')); return; }
    if (!found.length) { list.replaceChildren(el('li', { class: 'find__msg' }, '못 찾았어. 아래에 직접 적어도 돼.')); return; }
    list.replaceChildren(...found.map(x => {
      const btn = el('button', { type: 'button', class: 'find__item' + (x.cover ? ' has-cover' : '') },
        x.cover ? el('img', { class: 'find__cover', src: coverUrl(x.cover, 'S'), alt: '', loading: 'lazy' }) : null,
        el('b', null, x.title),
        el('span', null, [x.author, x.year, x.pages ? `${num(x.pages)}쪽` : ''].filter(Boolean).join(' · ') || '지은이 모름'));
      btn.addEventListener('click', () => {
        picked = x;
        F('title').value = x.title;
        F('author').value = x.author;
        if (x.pages) F('pages').value = x.pages;
        setTitleError(false);
        list.hidden = true;
        $('#book-status').textContent = '찾은 책으로 채웠어. 틀린 데가 있으면 고쳐 줘.';
        updatePreview();
      });
      return el('li', null, btn);
    }));
  }
  $('#find-go').addEventListener('click', runFind);
  $('#find-q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runFind(); } }); // 엔터로 책이 꽂히지 않게

  function submitBook(again) {
    const title = F('title').value.trim();
    if (!title) { setTitleError(true); F('title').focus(); return; }
    const firstBook = !editing && guideNow() === 'first';
    const p = parseInt(F('pages').value, 10);
    const data = {
      title,
      author: F('author').value.trim(),
      pages: p > 0 ? Math.min(3000, p) : null,
      read: F('read').value || today(),
      color: F('color').value || 'auto',
      memo: F('memo').value.trim(),
      rating: formRating,
      reading: F('reading').checked,
    };
    // 찾아서 고른 책이면 번호를 함께 적어 둔다. 제목을 손으로 바꿨으면 뗀다.
    const from = picked && picked.title === title ? picked : editing && editing.title === title ? editing : null;
    data.isbn = from ? from.isbn || '' : '';
    data.cover = from ? from.cover || '' : '';
    data.src = from ? from.src || '' : '';
    let where = F('where').value || 'desk';
    let fell = false;
    const keepsSpot = editing && editing.where === where;
    if (where !== 'desk' && !keepsSpot && count(where) >= CAP) { where = 'desk'; fell = true; }

    if (editing) {
      const b = editing;
      const moved = b.where !== where;
      Object.assign(b, data);
      if (!b.reading) b.at = null;
      if (moved) { b.where = where; b.pos = nextPos(); }
      save();
      dlgBook.close();
      render(moved ? new Map([[b.id, 120]]) : null);
      if (moved) { goZone(where); announce(b, fell); }
      return;
    }

    const b = { id: uid(), n: ++state.seq, ...data, sec: 0, at: null, review: '', quotes: [], where, pos: nextPos(), sample: false };
    state.books.push(b);
    save();
    if (where === 'desk' && !firstFree()) fell = true; // 책장이 전부 차서 책상으로 간 경우
    if (again) {
      render(new Map([[b.id, 0]]));
      $('#book-status').textContent = `${b.title}, ${placeName(where)}에 ${where === 'desk' ? '올려 뒀어' : '꽂았어'}. 다음 책을 적어 줘.`;
      const keepWhere = where !== 'desk' && count(where) >= CAP ? firstFree() || 'desk' : where;
      fillWhere(null);
      F('where').value = keepWhere;
      $('#hint-where').hidden = !!firstFree();
      F('title').value = ''; F('author').value = ''; F('pages').value = ''; F('memo').value = '';
      F('color').value = 'auto';
      updatePreview();
      F('title').focus();
    } else if (firstBook) {
      dlgBook.close();
      landFirst(b);
    } else {
      dlgBook.close();
      render(new Map([[b.id, 180]]));
      goZone(where);
      announce(b, fell);
    }
  }

  /* ---------- 책 펼치기: 느낀 점과 좋아하는 문구 ---------- */

  const dlgPages = $('#dlg-pages');
  let pagesId = null;

  /* ---------- 배경 소리: 파일 없이 코드로 만든 잔잔한 소리(빗소리, 장작 타는 소리, 느린 화음) ----------
     음악 파일은 약관을 확인한 곳에서만 가져오기로 해서, 그 전까지는 이것만 쓴다. 켜고 끄는 건 이 브라우저에만 기억한다. */
  // 배경 소리(2026-12-02): 피아노(녹음)와 주변 소리(코드로 만든 소리)를 따로 켠다. 처음에는 둘 다 꺼져 있다.
  // 피아노는 Wikimedia Commons의 CC0 녹음을 그 주소에서 그대로 불러온다(내려받아 두지 않는다). 확인: research/2026-12-02 피아노 음원 확인.md
  const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/';
  const PIANO = [
    { title: '바흐, 평균율 1권 전주곡 1번', by: 'Kimiko Ishizaka', src: COMMONS + 'b/b6/Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier%2C_Book_1_-_01_Prelude_No._1_in_C_major%2C_BWV_846.ogg/Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier%2C_Book_1_-_01_Prelude_No._1_in_C_major%2C_BWV_846.ogg.mp3' },
    { title: '사티, 짐노페디 1번', by: 'Teknopazzo', src: COMMONS + 'b/b7/Gymnopedie_No._1..ogg/Gymnopedie_No._1..ogg.mp3' },
    { title: '바흐, 골드베르크 변주곡 아리아', by: 'Kimiko Ishizaka', src: COMMONS + 'e/e6/Kimiko_Ishizaka_-_01_-_Aria.ogg/Kimiko_Ishizaka_-_01_-_Aria.ogg.mp3' },
  ];
  const SOUND_KEY = 'book-room.sound';
  const soundPref = () => {
    try { const v = JSON.parse(localStorage.getItem(SOUND_KEY) || '{}'); return { music: !!(v && v.music), amb: !!(v && v.amb) }; } catch (e) { return { music: false, amb: false }; }
  };
  let pref = soundPref();
  let audio = null; // { ctx, master, musicG, ambG, layers, el, track, timers }
  function noiseBuf(ctx, kind) { // 'white' 또는 'brown'(낮게 웅웅), 4초를 돌린다
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w * 0.5;
    }
    // 끝과 처음을 이어 붙인 자리에서 딱 소리가 나지 않게 양 끝을 살짝 겹친다
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[len - fade + i] * (1 - k); }
    return buf;
  }
  function audioInit() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    const musicG = ctx.createGain(); musicG.gain.value = 0; musicG.connect(master);
    const ambG = ctx.createGain(); ambG.gain.value = 0; ambG.connect(master);
    const white = noiseBuf(ctx, 'white'), brown = noiseBuf(ctx, 'brown');
    // 한 겹: 잡음 → 거르개 → 세기. 세기는 곳마다 바꾼다
    const layer = (buf, type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(ambG); src.start(ctx.currentTime + Math.random());
      return g;
    };
    const sway = (g, hz, depth) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = hz; og.gain.value = depth; o.connect(og); og.connect(g.gain); o.start(); };
    const layers = {
      rain: layer(brown, 'lowpass', 1500),          // 창밖 빗소리(방, 다락)
      fire: layer(brown, 'lowpass', 240),           // 벽난로의 낮은 불 소리(끝판왕 서재). 탁탁 소리는 뺐다
      air: layer(brown, 'lowpass', 380),            // 도서관의 조용한 공기
      wind: layer(white, 'bandpass', 420, 0.6),     // 마을 바람
      water: layer(white, 'bandpass', 1700, 0.45),  // 개울과 분수
    };
    sway(layers.wind, 0.06, 0.02);
    sway(layers.fire, 0.31, 0.03);
    // 새소리(낮, 마을)와 귀뚜라미(밤, 마을): 짧은 소리를 띄엄띄엄
    const critters = ctx.createGain(); critters.gain.value = 0; critters.connect(ambG);
    layers.critters = critters;
    const chirp = () => {
      if (critters.gain.value < 0.01) return;
      const t = ctx.currentTime, night = isNight();
      const n = night ? 3 : 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), at = t + i * (night ? 0.09 : 0.16);
        o.type = 'sine';
        if (night) o.frequency.setValueAtTime(4300, at);
        else { const f0 = 2300 + Math.random() * 1400; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.3), at + 0.08); }
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(night ? 0.025 : 0.05, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0005, at + (night ? 0.06 : 0.12));
        o.connect(g); g.connect(critters); o.start(at); o.stop(at + 0.2);
      }
    };
    const el = new Audio();
    el.crossOrigin = 'anonymous'; // Commons가 교차 출처를 허락한다(그래야 세기를 고를 수 있다)
    el.preload = 'none';
    try { ctx.createMediaElementSource(el).connect(musicG); } catch (e) { /* 못 이으면 그냥 element 소리로 나온다 */ }
    el.addEventListener('ended', () => nextTrack());
    el.addEventListener('error', () => { if (pref.music) slip({ text: '피아노를 불러오지 못했어. 인터넷이 이어져 있는지 봐 줘.' }); });
    audio = { ctx, master, musicG, ambG, layers, el, track: Math.floor(Math.random() * PIANO.length), timers: [] };
    audio.timers.push(setInterval(() => { if (Math.random() < 0.4) chirp(); }, 1400), setInterval(soundPlace, 1000));
    return audio;
  }
  const isNight = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };
  function nextTrack(first) {
    if (!audio) return;
    if (!first) audio.track = (audio.track + 1) % PIANO.length;
    const t = PIANO[audio.track];
    audio.el.src = t.src;
    if (pref.music) audio.el.play().catch(() => {});
    renderSoundNow();
  }
  // 지금 있는 곳에 맞는 주변 소리 세기
  function ambMix() {
    const z = { rain: 0, fire: 0, air: 0, wind: 0, water: 0, critters: 0 };
    const spot = window.Room3D && window.Room3D.soundSpot ? window.Room3D.soundSpot() : null;
    if (inTown) { z.wind = 0.07; z.critters = 1; z.water = 0.03 + 0.3 * (spot ? spot.water : 0); return z; }
    const th = state.theme;
    if (th === 'library') { z.fire = 0.5; z.rain = 0.05; }
    else if (th === 'publib') { z.air = 0.16; if (state.floor && state.floor.style === 'view') z.wind = 0.03; }
    else if (th === 'park') { z.water = 0.22; z.wind = 0.04; z.critters = 1; }
    else { z.rain = isNight() ? 0.17 : 0.1; z.air = 0.04; }
    return z;
  }
  function soundPlace() { // 곳을 옮기면 2초쯤에 걸쳐 바뀐다
    if (!audio) return;
    const t = audio.ctx.currentTime, mix = ambMix();
    Object.entries(audio.layers).forEach(([k, g]) => g.gain.setTargetAtTime(mix[k] || 0, t, 0.8));
    audio.musicG.gain.setTargetAtTime(pref.music ? (inTown ? 0.32 : 0.42) : 0, t, 0.6);
    audio.ambG.gain.setTargetAtTime(pref.amb ? 1 : 0, t, 0.6);
  }
  function applySound() {
    const any = pref.music || pref.amb;
    if (!any && !audio) { renderSoundBtn(); return; }
    if (!audio && !audioInit()) { renderSoundBtn(); return; }
    audio.ctx.resume();
    if (pref.music) { if (!audio.el.src) nextTrack(true); else audio.el.play().catch(() => {}); }
    else audio.el.pause();
    soundPlace();
    if (!any) setTimeout(() => { if (audio && !pref.music && !pref.amb) audio.ctx.suspend(); }, 1600);
    renderSoundBtn();
  }
  function setSound(next) {
    pref = { ...pref, ...next };
    try { localStorage.setItem(SOUND_KEY, JSON.stringify(pref)); } catch (e) { /* 기억 못 해도 지금은 된다 */ }
    applySound();
  }
  function renderSoundBtn() {
    const on = pref.music || pref.amb, btn = $('#sound-btn');
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '소리 고르기(켜져 있음)' : '소리 고르기(꺼져 있음)');
  }
  function renderSoundNow() {
    const now = $('#snd-now');
    if (!now) return;
    const t = audio && PIANO[audio.track];
    now.textContent = pref.music && t ? `지금 피아노: ${t.title} · 연주 ${t.by}` : '';
  }
  const dlgSound = $('#dlg-sound');
  function openSound() {
    $('#snd-music').checked = pref.music;
    $('#snd-amb').checked = pref.amb;
    renderSoundNow();
    dlgSound.showModal();
  }
  $('#snd-music').addEventListener('change', e => setSound({ music: e.target.checked }));
  $('#snd-amb').addEventListener('change', e => setSound({ amb: e.target.checked }));
  $('#snd-next').addEventListener('click', () => { if (!pref.music) setSound({ music: true }); else nextTrack(); });
  renderSoundBtn();
  // 켜 둔 채 다시 열었으면 첫 손길에 다시 켠다(브라우저가 소리를 먼저 막아서)
  if (pref.music || pref.amb) addEventListener('pointerdown', () => applySound(), { once: true });
  document.addEventListener('visibilitychange', () => {
    if (!audio || !(pref.music || pref.amb)) return;
    if (document.hidden) { audio.ctx.suspend(); audio.el.pause(); } else { audio.ctx.resume(); if (pref.music) audio.el.play().catch(() => {}); }
  });

  /* ---------- 찾기(책상의 옛날 모니터): 제목, 지은이, 메모, 느낀 점, 좋아하는 문구에서 ---------- */
  const dlgSrch = $('#dlg-srch');
  function openSrch() {
    $('#srch-q').value = '';
    renderSrch();
    dlgSrch.showModal();
    setTimeout(() => $('#srch-q').focus(), 30);
  }
  function renderSrch() {
    const q = $('#srch-q').value.trim().toLowerCase();
    const box = $('#srch-list');
    $('#srch-where').textContent = visiting ? `${visiting.name}의 책에서 찾아.` : '내가 적은 책, 느낀 점, 좋아하는 문구에서 찾아.';
    if (!q) { box.replaceChildren(); $('#srch-none').hidden = true; return; }
    const cut = (t, i) => (i > 18 ? '…' : '') + t.slice(Math.max(0, i - 18), i + q.length + 30) + (t.length > i + q.length + 30 ? '…' : '');
    const hits = [];
    state.books.forEach(b => {
      const fields = [['제목', b.title], ['지은이', b.author], ['메모', b.memo], ['느낀 점', b.review], ...(visiting ? [] : (b.quotes || []).map(x => ['문구', x.text]))];
      const f = fields.find(([, t]) => t && t.toLowerCase().includes(q));
      if (f) hits.push({ b, label: f[0], text: f[0] === '제목' ? (b.author || '') : cut(f[1], f[1].toLowerCase().indexOf(q)) });
    });
    $('#srch-none').hidden = hits.length > 0;
    box.replaceChildren(...hits.slice(0, 50).map(({ b, label, text }) => el('li', null,
      el('button', { type: 'button', class: 'srch__hit', 'data-srch': b.id },
        el('b', null, b.title), el('span', { class: 'srch__tag' }, label), text ? el('span', { class: 'srch__text' }, text) : ''))));
  }
  $('#srch-q').addEventListener('input', renderSrch);
  $('#srch-list').addEventListener('click', e => {
    const h = e.target.closest('[data-srch]');
    if (!h) return;
    dlgSrch.close();
    openPages(h.dataset.srch);
  });

  // 책 창의 "읽은 시간": 합계와 최근 다섯 번
  function renderBookLog(b) {
    const log = b.log || [];
    $('#pg-log').hidden = !b.sec && !log.length;
    $('#pg-log-sum').textContent = b.sec ? span(b.sec) : '';
    const md = k => { const [, m, d] = k.split('-'); return `${+m}월 ${+d}일`; };
    $('#pg-log-list').replaceChildren(...log.slice(-5).reverse().map(([d, sec, place]) => el('li', null, el('span', null, md(d) + (place ? ` · ${place}` : '')), el('b', null, span(sec)))));
    const logged = log.reduce((a, x) => a + x[1], 0);
    $('#pg-log-note').hidden = !(b.sec > logged + 30);
    $('#pg-log-note').textContent = log.length ? '그 전에 잰 시간은 날짜 없이 합계에만 있어.' : '날짜별 기록은 이번부터 남아. 지금까지는 합계만 있어.';
  }

  function openPages(id) {
    const b = state.books.find(b => b.id === id);
    if (!b) return;
    pagesId = id;
    const s = spec(b);
    const sp = $('#spread');
    sp.style.setProperty('--c', s.c);
    sp.classList.toggle('is-serif', s.serif);
    $('#pg-title').textContent = b.title;
    $('#pg-author').textContent = b.author;
    $('#pg-author').hidden = !b.author;
    $('#pg-stamp').textContent = when(b);
    $('#pg-facts').textContent = `${num(b.n)}번째 책${b.pages ? ` · ${num(b.pages)}쪽` : ''} · ${placeName(b.where)}`
      + (b.reading && b.at ? ` · ${num(b.at)}쪽까지${b.pages ? `(${Math.min(100, Math.round(b.at / b.pages * 100))}%)` : ''}` : '')
      + (b.sec ? ` · 읽은 시간 ${span(b.sec)}` : '');
    renderBookLog(b);
    renderCover(b);
    $('#pg-memo').textContent = b.memo;
    $('#pg-memo').hidden = !b.memo;
    // 별점: 내 책은 눌러서 매기고, 남의 책은 매긴 것만 보인다
    $('#pg-rate').hidden = !!visiting && !b.rating;
    const standNote = () => { $('#pg-stand').hidden = standBook() !== b; };
    $('#pg-stars').replaceChildren(starRow(b.rating || 0, 'pg-rating', visiting ? null : v => {
      b.rating = v;
      save();
      render();
      standNote();
    }));
    standNote();

    const ro = !!visiting;
    $('#pg-review-wrap').hidden = ro;
    $('#pg-quoteform').hidden = ro;
    $('#pg-edit').hidden = ro;
    $('#pg-go').hidden = false;
    $('#pg-read').hidden = ro;
    $('#pg-wish').hidden = !ro; // 도서관·이웃 서재의 책은 내 읽고 싶은 책에 담을 수 있다
    $('#pg-wish').onclick = () => addWish({ title: b.title, author: b.author, pages: b.pages, isbn: b.isbn, cover: b.cover }, visiting ? visiting.name : '');
    const timing = !ro && !!home.timer && home.timer.id === b.id;
    $('#pg-read').textContent = timing ? '시간 재는 중' : '이 책 읽기';
    $('#pg-read').disabled = timing;
    $('#pg-done').hidden = ro || !b.reading;
    $('#pg-review').value = b.review;
    const read = $('#pg-review-read');
    read.hidden = !ro;
    read.textContent = b.review || '남긴 글이 없어.';
    read.classList.toggle('is-none', !b.review);
    renderQuotes(b);

    const list = shown(b.where);
    const i = list.findIndex(x => x.id === b.id);
    $('#pg-prev').disabled = i <= 0;
    $('#pg-next').disabled = i >= list.length - 1;
    if (!dlgPages.open) dlgPages.showModal();
  }

  function renderQuotes(b) {
    const ro = !!visiting;
    const ul = $('#pg-quotes');
    ul.replaceChildren(...b.quotes.map((q, i) => el('li', null,
      el('p', null, q.text),
      el('span', { class: 'quotes__page' }, q.page ? `${num(q.page)}쪽` : ''),
      !ro && el('button', { type: 'button', class: 'iconbtn', 'data-quote-del': String(i), 'aria-label': '이 문구 지우기' }, icon('M5 5l10 10M15 5L5 15')))));
    $('#pg-noquote').hidden = b.quotes.length > 0;
    $('#pg-noquote').textContent = ro ? '남긴 문구가 없어.' : '아직 남긴 문구가 없어.';
  }

  function stepPages(dir) {
    const b = state.books.find(b => b.id === pagesId);
    if (!b) return;
    const list = shown(b.where);
    const next = list[list.findIndex(x => x.id === b.id) + dir];
    if (next) openPages(next.id);
  }

  $('#pg-review').addEventListener('input', e => {
    const b = state.books.find(b => b.id === pagesId);
    if (!b || visiting) return;
    b.review = e.target.value.slice(0, 2000);
    save();
  });
  $('#pg-quoteform').addEventListener('submit', e => {
    e.preventDefault();
    const b = state.books.find(b => b.id === pagesId);
    if (!b || visiting) return;
    const f = e.target.elements;
    const text = f.namedItem('text').value.trim();
    if (!text) { f.namedItem('text').focus(); return; }
    if (b.quotes.length >= 30) return;
    const page = parseInt(f.namedItem('page').value, 10);
    b.quotes.push({ text: text.slice(0, 300), page: page > 0 ? Math.min(3000, page) : null });
    save();
    f.namedItem('text').value = '';
    f.namedItem('page').value = '';
    renderQuotes(b);
    f.namedItem('text').focus();
  });
  $('#pg-prev').addEventListener('click', () => stepPages(-1));
  $('#pg-next').addEventListener('click', () => stepPages(1));
  dlgPages.addEventListener('close', () => { pagesId = null; });

  /* ---------- 동네: 문으로 나가 남의 집을 구경한다 ---------- */

  const dlgTown = $('#dlg-town');

  // 예시 이웃의 집을 만든다. 책은 예시 목록에서, 읽은 날은 지어낸 값이다.
  function houseOf(n) {
    let d = new Date(2024, 2, 3);
    const books = n.pick.map((k, i) => {
      const [title, author, pages] = SAMPLE[k];
      d = new Date(d.getTime() + (20 + hash(title + n.id) % 40) * 864e5);
      const onDesk = i >= n.pick.length - 2;
      return { id: `${n.id}-${k}`, n: i + 1, title, author, pages, read: iso(d > new Date() ? new Date() : d), color: 'auto', memo: '', rating: [0, 3, 4, 4, 5, 5][hash(title + n.id + 'r') % 6], review: n.reviews[k] || '', quotes: [], where: onDesk ? 'desk' : 'c1', pos: i, sample: true };
    });
    const h = normalize({
      room: { name: n.name, paint: n.paint, open: true, light: n.light || 'auto', items: n.items || {}, furnished: !!n.items, size: n.size || 'm' },
      cases: [{ id: 'c1', name: '책장 1', sort: 'added', ...(n.caseAt ? { at: n.caseAt } : {}) }], books, seq: books.length,
    });
    h.readers = n.readers || []; // 저장하지 않는 값
    h.theme = n.theme || null;   // 저장하지 않는 값. 'library'면 3D가 끝판왕 서재로 그린다
    h.floor = n.theme === 'publib' ? LIB_FLOORS.find(f => (f.n === 1 ? 'n5' : `n5-${f.n}`) === n.id) || null : null; // 도서관이면 몇 층인지
    return h;
  }

  function renderTown() {
    const mine = el('li', null,
      el('div', null, el('b', null, home.room.name), el('span', { class: 'houses__tag' }, '내 집'),
        el('p', null, `책 ${num(home.books.length)}권 · 지금 ${home.room.open ? '누구나 구경' : '나만 보기'}`)),
      visiting || inTown ? el('button', { type: 'button', class: 'btn btn--primary', 'data-act': 'go-home' }, '들어가기')
        : el('span', { class: 'houses__here' }, '여기 있어'));
    const rows = NEIGHBORS.map(n => el('li', null,
      el('div', null, el('b', null, n.name), el('span', { class: 'houses__tag' }, '예시'),
        el('p', null, n.open ? `책 ${n.pick.length}권${n.word ? ` · ${n.word}` : ''}` : '나만 보기로 해 둔 집이야.')),
      !n.open ? el('span', { class: 'houses__here' }, '들어갈 수 없어')
        : visiting && !inTown && visiting.id === n.id ? el('span', { class: 'houses__here' }, '여기 있어')
        : el('button', { type: 'button', class: 'btn', 'data-visit': n.id }, '들어가기')));
    $('#houses').replaceChildren(mine, ...rows);
  }

  // 문 밖 마을로 나간다
  // 문을 지날 때 잠깐 어두워졌다 밝아진다
  function fade(fn) {
    const v = $('#veil');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fn(); return; }
    v.classList.add('is-on');
    setTimeout(() => { fn(); setTimeout(() => v.classList.remove('is-on'), 240); }, 190);
  }
  const goTown = () => fade(goTownNow);
  const enterHouse = (next, who) => fade(() => enterHouseNow(next, who));

  function goTownNow() {
    if (sizing) endSizing(false); // 방 크기 미리보기 중에 나가면 되돌린다
    const from = visiting ? visiting.base || visiting.id : 'me';
    state = home;
    visiting = null;
    inTown = true;
    focus = null;
    if (dlgTown.open) dlgTown.close();
    applyPaint();
    render();
    setHint();
    if (window.Room3D) window.Room3D.town(from);
  }

  // 마을에서 집 문으로 걸어 들어갔다
  function enterById(id) {
    if (String(id).startsWith('v-')) { slip({ text: '빈집이야. 아직 주인이 없어. 나중에 다른 사람의 서재가 들어올 자리야.' }); return; }
    if (id === 'me') { enterHouse(home, null); slip({ text: '내 집에 들어왔어.' }); }
    else visit(id);
  }

  function enterHouseNow(next, who) {
    if (sizing) endSizing(false);
    state = next;
    visiting = who;
    inTown = false;
    focus = null;
    if (dlgTown.open) dlgTown.close();
    applyPaint();
    if (window.Room3D) window.Room3D.enter();
    render();
    setHint();
  }

  // 엘리베이터: 층을 고르면 문이 닫혔다 열리며 그 층으로
  const dlgLift = $('#dlg-lift');
  function openLift() {
    const now = state.floor ? state.floor.n : 1;
    $('#lift-list').replaceChildren(...LIB_FLOORS.slice().reverse().map(f => el('li', null,
      el('button', { type: 'button', class: 'lift__btn' + (f.n === now ? ' is-here' : ''), 'data-floor': f.n, disabled: f.n === now ? '' : null },
        el('b', null, `${f.n}`), el('span', null, f.name.replace(/^\d층 · /, ''))))));
    dlgLift.showModal();
  }
  $('#lift-list').addEventListener('click', e => {
    const b = e.target.closest('[data-floor]');
    if (!b) return;
    dlgLift.close();
    goFloor(+b.dataset.floor);
  });
  function goFloor(fn) {
    const f = LIB_FLOORS.find(x => x.n === fn);
    if (!f) return;
    const n = libFloor(f);
    enterHouse(houseOf(n), { id: n.id, name: f.n === 1 ? n.name : `마을 도서관 ${f.n}층`, base: 'n5' });
    const last = f.name.charCodeAt(f.name.length - 1), batchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 > 0;
    slip({ text: `띵. ${f.name}${batchim ? '이야' : '야'}.` });
  }

  // 내 집 2층 다락(작은 방 7x6m, 지붕 아래). 별 다섯 개를 준 내 책이 책장에 모여 있고, 안락의자 둘에서 읽는다.
  // 꾸미기는 아직 1층에서만 한다(다락은 정해 둔 가구)
  const ATTIC_ITEMS = {
    desk: { k: 'desk', x: 1.25, z: -2.63, r: 0 },
    rugA: { k: 'rugRound', x: -1.5, z: 0.9, r: 0 },
    seatA: { k: 'loungeChair', x: -2.75, z: 0.35, r: 1 }, seatB: { k: 'loungeChair', x: -2.75, z: 1.85, r: 1 },
    sideA: { k: 'sideTable', x: -2.95, z: 1.1, r: 1 },
    lampA: { k: 'lampRoundFloor', x: -2.0, z: -0.65, r: 0 },
    plantA: { k: 'pottedPlant', x: 2.9, z: -2.55, r: 0 },
    plantB: { k: 'plantSmall2', x: -0.2, z: -2.75, r: 0 },
  };
  function atticOf() {
    const five = home.books.filter(b => b.rating === 5 && !b.sample && !b.reading).sort((a, b) => (b.read || '').localeCompare(a.read || ''));
    const h = normalize({
      room: { name: '내 다락', paint: home.room.paint, open: false, light: home.room.light, avatar: home.room.avatar, items: ATTIC_ITEMS, furnished: true, size: 's' },
      cases: [{ id: 'c1', name: '별 다섯 개', sort: 'read', at: { x: -1.7, z: -2.855, r: 0 } }],
      books: five.slice(0, CAP).map((b, i) => ({ ...b, where: 'c1', pos: i })), seq: home.seq,
    });
    h.readers = [];
    h.theme = 'attic';
    h.floor = null;
    h.attic = true;
    return h;
  }
  function goAttic() {
    if (visiting || inTown) return;
    const n = myBooks();
    if (n < ATTIC_AT) { slip({ text: `계단 위는 2층 다락이야. 책을 ${ATTIC_AT}권 꽂으면 열려. 지금 ${n}권.` }); return; }
    const up = atticOf(), five = up.books.length;
    enterHouse(up, { id: 'me-2', name: '내 다락', base: 'me', mine: true });
    slip({ text: five ? `다락에 올라왔어. 별 다섯 개를 준 책 ${num(five)}권이 책장에 모여 있어.` : '다락에 올라왔어. 별 다섯 개를 준 책이 여기 책장에 모여. 아직 한 권도 없어.' });
  }

  function visit(id) {
    const n = NEIGHBORS.find(n => n.id === id);
    if (!n) return;
    if (!n.open) { slip({ text: `${n.name}: 나만 보기로 해 둔 집이라 들어갈 수 없어.` }); return; }
    enterHouse(houseOf(n), { id: n.id, name: n.name });
    slip({ text: `${n.name}에 들어왔어. 구경만 할 수 있어.` });
  }

  function goHome() {
    if (!visiting && !inTown) return;
    enterHouse(home, null);
    slip({ text: '내 집으로 돌아왔어.' });
  }

  /* ---------- 예시, 책장 ---------- */

  function fillSample() {
    if (visiting) return;
    const wasFirst = guideNow() === 'first';
    const fresh = new Map();
    const now = new Date();
    let d = new Date(2024, 0, 14);
    SAMPLE.forEach(([title, author, pages], i) => {
      d = new Date(d.getTime() + (18 + hash(title) % 17) * 864e5);
      if (d > now) d = now;
      const onDesk = i >= SAMPLE.length - 4;
      const where = onDesk ? 'desk' : firstFree() || 'desk';
      const b = { id: uid(), n: ++state.seq, title, author, pages, read: iso(d), color: 'auto', memo: '', rating: 3 + hash(title + 'r') % 3, review: '', quotes: [], where, pos: nextPos(), sample: true };
      state.books.push(b);
      fresh.set(b.id, 60 + i * 28);
    });
    if (wasFirst) { // 처음 온 사람이 예시부터 봤으면 꽂힌 걸 보여 준 뒤 같은 안내로 이어 간다
      guideStep = 'shelf';
      home.guide = 'walk';
      shelfText = `예시 책 ${SAMPLE.length}권이 꽂혔어. 책이 쌓이면 이런 모습이야. 책등을 누르면 그 책을 펼쳐 볼 수 있어.`;
      coachHold = true;
      setTimeout(() => { coachHold = false; applyGuide(); }, 2600);
    }
    save();
    render(fresh);
    goZone(state.cases[0].id);
  }

  function addCase() {
    if (visiting || state.cases.length >= 30) return;
    let n = state.cases.length + 1;
    while (state.cases.some(c => c.name === `책장 ${n}`)) n++;
    const c = { id: 'c' + uid(), name: `책장 ${n}`, sort: 'added' };
    const spot = window.Room3D && window.Room3D.moreSpot(); // 점선으로 보이던 빈자리에 놓는다
    if (spot) c.at = spot;
    state.cases.push(c);
    save();
    render();
    if ($('#dlg-decor').open) renderDecor();
    else { goZone(c.id); slip({ text: `${c.name}을 놓았어. 지금은 시제품이라 그냥 놓을 수 있어.` }); }
  }

  /* ---------- 읽는 시간 재기 ---------- */
  // home.timer: { id 책, acc 지금까지 잰 초, t0 다시 재기 시작한 때(멈춰 있으면 null) }
  // 창을 닫았다 열면 멈춘 채로 이어 받는다. 닫혀 있던 동안은 세지 않는다.
  const dlgRead = $('#dlg-read');
  const dlgStop = $('#dlg-stop');
  const timerSec = () => { const t = home.timer; return t ? t.acc + (t.t0 ? (Date.now() - t.t0) / 1000 : 0) : 0; };
  const timerBook = () => (home.timer ? home.books.find(b => b.id === home.timer.id) || null : null);
  const saveHome = () => { try { localStorage.setItem(KEY, JSON.stringify(home)); } catch (e) { /* 저장 못 하는 브라우저 */ } };
  // 캐릭터를 책상 의자에 앉히거나 일으킨다(내 집 안에 있을 때만)
  // show: 책을 들고 와서 앉는 장면을 보여 준다(읽기를 처음 시작할 때만)
  const sit = (on, show) => {
    if (!window.Room3D || !window.Room3D.read) return;
    const b = timerBook();
    const ok = window.Room3D.read(!!on && !inTown, { color: b ? spec(b).c : null, show: !!show });
    document.documentElement.classList.toggle('is-seated', !!window.Room3D.seated);
    // 앉을 소파가 없으면 서서 읽는다(시간은 그대로 간다)
    if (on && !ok && inTown) slip({ text: '서서 읽는 중이야. 공원 긴 의자 앞에서 "책 읽기"를 누르면 앉아.' });
    if (on && show && !ok && !inTown) {
      slip({ text: visiting ? '빈 소파가 없어서 서서 읽어. 시간은 그대로 가.' : '앉을 소파가 없어서 서서 읽어. 꾸미기의 가구 들이기에서 안락의자를 들이면 거기 앉아.' });
    }
  };
  // 이 방에서 책 읽는 사람 수
  document.addEventListener('room:readers', e => {
    const n = e.detail | 0;
    $('#readers').hidden = n < 1;
    $('#readers-text').textContent = inTown ? `지금 공원에서 책 읽는 사람 ${n}명` : `지금 이 방에서 책 읽는 사람 ${n}명`;
  });
  document.addEventListener('room:stand', () => document.documentElement.classList.remove('is-seated'));
  // 읽는 동안 걸으려 하면: 움직이려면 먼저 멈추게 한다
  document.addEventListener('room:locked', () => {
    slip({ text: '읽는 중이라 자리에 앉아 있어. 움직이려면 잠깐 멈추거나 그만 읽어.', act: { label: '잠깐 멈춤', run: () => { if (home.timer && home.timer.t0) pauseRead(); } } });
  });

  // 앱을 벗어나면(다른 앱, 화면 꺼짐, 탭 바꿈) 시간을 멈춘다. 돌아오면 그동안도 읽었는지 묻는다(종이책을 읽느라 화면을 껐을 수도 있어서).
  let awayAt = 0;
  const leaveApp = () => {
    const t = home.timer;
    if (!t || !t.t0 || awayAt) return;
    t.acc = timerSec();
    t.t0 = null;
    awayAt = Date.now();
    saveHome();
    renderRead();
    sit(false);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { leaveApp(); return; }
    if (!awayAt) return;
    const away = Math.round((Date.now() - awayAt) / 1000);
    awayAt = 0;
    const t = home.timer;
    if (!t || t.t0) return;
    if (away < 15) { t.acc += away; pauseRead(); return; } // 잠깐 다녀온 건 읽은 것으로 치고 이어 간다
    slip({ text: `앱 밖에 있던 ${span(away)}은 빼고 멈춰 뒀어. 그동안 종이책을 읽었으면 넣어 줘.`,
      act: { label: '그 시간도 넣기', run: () => { const tt = home.timer; if (!tt || tt.t0) return; tt.acc += away; pauseRead(); } } });
  });
  addEventListener('pagehide', leaveApp);
  document.addEventListener('room:cine', e => document.documentElement.classList.toggle('is-cine', !!e.detail));

  function renderRead() {
    const t = home.timer, b = timerBook();
    const on = !!(t && b);
    $('#readbar').hidden = !on;
    document.documentElement.classList.toggle('is-reading', on);
    if (!on) return;
    $('#read-title').textContent = b.title;
    $('#read-state').textContent = t.t0 ? '읽는 중' : '잠깐 멈춤';
    $('#read-clock').textContent = clock(timerSec());
    $('#read-pause').textContent = t.t0 ? '잠깐 멈춤' : '이어서 읽기';
  }

  let ticker = 0, kept = 0;
  function tickOn() {
    clearInterval(ticker);
    ticker = setInterval(() => {
      const t = home.timer;
      if (!t) { clearInterval(ticker); return; }
      if (!t.t0) return;
      $('#read-clock').textContent = clock(timerSec());
      if (Date.now() - kept > 10000) { // 창이 갑자기 닫혀도 남게 가끔 적어 둔다
        kept = Date.now();
        t.acc = timerSec();
        t.t0 = Date.now();
        saveHome();
      }
    }, 1000);
  }

  function startRead(id) {
    const b = home.books.find(b => b.id === id);
    if (!b) return;
    const t = home.timer;
    if (t && t.id !== id && timerBook()) { openStop(); return; } // 다른 책을 재던 중이면 그것부터 정리한다
    home.timer = { id, acc: t && t.id === id ? timerSec() : 0, t0: Date.now(), place: inTown ? '공원' : visiting ? visiting.name : '내 방' };
    saveHome();
    renderRead();
    tickOn();
    if (inTown) sit(true);
    else fade(() => sit(true, true)); // 화면이 바뀌면서 책을 들고 와 소파에 앉는다(남의 집에서도)
  }

  function pauseRead() {
    const t = home.timer;
    if (!t) return;
    if (t.t0) { t.acc = timerSec(); t.t0 = null; sit(false); }
    else { t.t0 = Date.now(); tickOn(); sit(true); }
    saveHome();
    renderRead();
  }

  // 그만 읽기: 멈춰 두고, 어디까지 읽었는지 묻는다
  function openStop() {
    const t = home.timer, b = timerBook();
    if (!t || !b) { home.timer = null; renderRead(); return; }
    if (t.t0) { t.acc = timerSec(); t.t0 = null; saveHome(); renderRead(); sit(false); }
    $('#stop-sum').textContent = `${b.title}, ${span(t.acc)} 읽었어.`;
    $('#stop-at-wrap').hidden = !b.reading;
    const inp = $('#stop-at');
    inp.value = b.at || '';
    inp.max = b.pages || 3000;
    $('#stop-of').textContent = b.pages ? `전체 ${num(b.pages)}쪽` : '';
    if (!dlgStop.open) dlgStop.showModal();
  }

  function stopRead(keep) {
    const t = home.timer, b = timerBook();
    home.timer = null;
    let text = '이번에 잰 시간은 적지 않았어.';
    if (t && b && keep) {
      const sec = Math.round(t.acc);
      const d = today();
      b.sec = (b.sec || 0) + sec;
      b.log = [...(b.log || []), [d, sec, t.place || '']].slice(-100);
      home.days[d] = (home.days[d] || 0) + sec;
      const at = parseInt($('#stop-at').value, 10);
      if (b.reading && at > 0) b.at = Math.min(b.pages || 3000, at);
      text = `${span(sec)} 읽었어. 오늘은 모두 ${span(home.days[d])}.`;
      if (b.reading && b.pages && b.at >= b.pages) text += ' 끝까지 읽었으면 책을 펼쳐서 "다 읽었어"를 눌러 줘.';
    }
    saveHome();
    if (dlgStop.open) dlgStop.close();
    renderRead();
    sit(false);
    render();
    slip({ text });
  }

  // 책 읽기 창: 어느 책을 읽을지 고른다
  function openRead() {
    if (home.timer && timerBook()) { slip({ text: '지금 시간을 재는 책이 있어. 위쪽 막대에서 멈추거나 그만 읽을 수 있어.' }); return; }
    const newest = (a, b) => b.pos - a.pos;
    const reading = home.books.filter(b => b.reading).sort(newest);
    const rest = home.books.filter(b => !b.reading).sort(newest).slice(0, 300);
    const opt = b => el('option', { value: b.id }, b.title);
    const sel = $('#read-book');
    sel.replaceChildren();
    if (reading.length) sel.append(el('optgroup', { label: '읽는 중인 책' }, ...reading.map(opt)));
    if (rest.length) sel.append(el('optgroup', { label: '다 읽은 책(다시 읽기)' }, ...rest.map(opt)));
    const none = !home.books.length;
    $('#read-pick').hidden = none;
    $('#read-none').hidden = !none;
    $('#read-go').disabled = none;
    dlgRead.showModal();
  }

  // 읽는 중이던 책을 다 읽었다: 오늘 날짜를 찍고, 책상에 있었으면 책장으로 옮긴다
  function finishBook(b) {
    if (!b || visiting || !b.reading) return;
    if (home.timer && home.timer.id === b.id) { dlgPages.close(); openStop(); return; } // 재던 시간부터 정리한다
    b.reading = false;
    b.read = today();
    b.at = null;
    let moved = false;
    if (b.where === 'desk') {
      const free = firstFree();
      if (free) { b.where = free; b.pos = nextPos(); moved = true; }
    }
    save();
    dlgPages.close();
    render(new Map([[b.id, 120]]));
    if (moved) goZone(b.where);
    announce(b, false);
  }

  $('#read-go').addEventListener('click', () => { const id = $('#read-book').value; dlgRead.close(); startRead(id); });
  $('#read-new').addEventListener('click', () => { dlgRead.close(); openBook(null, 'desk', true); });
  $('#stop-keep').addEventListener('click', () => stopRead(true));
  $('#stop-drop').addEventListener('click', () => stopRead(false));
  $('#stop-more').addEventListener('click', () => { dlgStop.close(); pauseRead(); });
  $('#pg-read').addEventListener('click', () => { const id = pagesId; dlgPages.close(); startRead(id); });
  $('#pg-done').addEventListener('click', () => finishBook(state.books.find(b => b.id === pagesId)));
  renderRead();
  if (home.timer) tickOn();

  /* ---------- 기록 창 ---------- */

  const dlgLog = $('#dlg-log');
  let logSort = { key: 'n', dir: -1 };

  /* ---------- 한눈에 보는 결산(기록 창 맨 위) ----------
     읽은 날은 시간을 잰 날(days)과 책을 다 읽은 날을 합친 것이다. 오늘 아직 안 읽었으면 어제까지 이어진 날을 센다. */
  const dayMs = 864e5;
  const noon = k => Date.parse(`${k}T12:00:00`);
  /* ---------- 읽고 싶은 책: 아직 안 읽은 책을 담아 둔다(책장에 안 꽂고 책상 옆 더미에). 도서관·이웃 서재의 책도 담을 수 있다 ---------- */
  function addWish(w, from) {
    if (home.wish.some(x => x.title === w.title && (x.author || '') === (w.author || ''))) { slip({ text: `${w.title}, 이미 읽고 싶은 책에 있어.` }); return false; }
    home.wish.push({ id: uid(), title: w.title, author: w.author || '', pages: w.pages || null, isbn: w.isbn || '', cover: w.cover || '', from: from || '', added: today() });
    saveHome();
    render();
    slip({ text: `${w.title}, 읽고 싶은 책에 담았어. 내 방 책상 옆에 쌓여 있고, 기록 창에서 읽기 시작할 수 있어.` });
    return true;
  }
  function startWish(id) { // 읽기 시작: 책장에 "읽는 중"으로 꽂고 더미에서 뺀다
    if (visiting || inTown) return;
    const i = home.wish.findIndex(w => w.id === id);
    if (i < 0) return;
    const w = home.wish[i], where = firstFree() || 'desk';
    const b = { id: uid(), n: ++home.seq, title: w.title, author: w.author, pages: w.pages, read: today(), color: 'auto', memo: '', rating: 0, isbn: w.isbn, src: w.isbn || w.cover ? 'ol' : '',
      cover: w.cover, reading: true, sec: 0, at: null, review: '', quotes: [], where, pos: nextPos(), sample: false, log: [] };
    home.books.push(b);
    home.wish.splice(i, 1);
    saveHome();
    if (dlgLog.open) dlgLog.close();
    render(new Map([[b.id, 200]]));
    slip({ text: `${b.title}, 읽는 중으로 ${placeName(where)}에 꽂았어. 책 읽기를 누르면 시간을 재.` });
  }
  function renderWish() {
    const box = $('#wish');
    box.hidden = !!visiting;
    if (visiting) return;
    $('#wish-n').textContent = home.wish.length ? `${home.wish.length}권` : '';
    $('#wish-empty').hidden = home.wish.length > 0;
    $('#wish-list').replaceChildren(...home.wish.slice().reverse().map(w => el('li', null,
      w.cover ? el('img', { class: 'wish__cover', src: coverUrl(w.cover, 'S'), alt: '', loading: 'lazy' }) : el('i', { class: 'wish__cover' }),
      el('div', null, el('b', null, w.title), el('span', null, [w.author, w.from ? `${w.from}에서 담음` : ''].filter(Boolean).join(' · '))),
      el('button', { type: 'button', class: 'btn', 'data-wish-start': w.id }, '읽기 시작'),
      el('button', { type: 'button', class: 'link', 'data-wish-drop': w.id }, '빼기'))));
  }
  $('#wish-list').addEventListener('click', e => {
    const a = e.target.closest('[data-wish-start]'), d = e.target.closest('[data-wish-drop]');
    if (a) startWish(a.dataset.wishStart);
    if (d) { home.wish = home.wish.filter(w => w.id !== d.dataset.wishDrop); saveHome(); render(); renderWish(); }
  });
  // 책 꽂기 창에서: 아직 안 읽은 책이면 꽂지 않고 담는다
  $('#wish-add').addEventListener('click', () => {
    const title = F('title').value.trim();
    if (!title) { setTitleError(true); F('title').focus(); return; }
    const from = picked && picked.title === title ? picked : null, p = parseInt(F('pages').value, 10);
    if (addWish({ title, author: F('author').value.trim(), pages: p > 0 ? Math.min(3000, p) : null, isbn: from ? from.isbn : '', cover: from ? from.cover : '' }, '')) dlgBook.close();
  });

  /* ---------- 다른 기록 붙여 넣기: 엑셀이나 다른 앱에서 복사한 줄(제목, 지은이, 다 읽은 날, 별점, 쪽수) ---------- */
  const dlgPaste = $('#dlg-paste');
  function parsePaste(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach(line => {
      if (!line.trim()) return;
      const cols = (line.includes('\t') ? line.split('\t') : line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)).map(c => c.replace(/^\s*"|"\s*$/g, '').trim());
      if (/^(제목|title|책\s*제목)$/i.test(cols[0])) return; // 머리줄
      const title = cols[0];
      if (!title) return;
      const b = { title: title.slice(0, 80), author: '', read: '', rating: 0, pages: null };
      cols.slice(1).forEach(c => {
        const dm = /^(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/.exec(c);
        const num = /^★?\s*(\d+(?:\.\d+)?)\s*(점|쪽|p|페이지)?$/i.exec(c);
        if (dm && !b.read) b.read = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
        else if (/^★+$/.test(c) && !b.rating) b.rating = Math.min(5, c.length);
        else if (num) { const v = +num[1]; if (!b.rating && v >= 1 && v <= 5 && !/쪽|p|페이지/i.test(num[2] || '')) b.rating = Math.round(v); else if (!b.pages && v > 10 && v <= 3000) b.pages = Math.round(v); }
        else if (!b.author && c) b.author = c.slice(0, 60);
      });
      out.push(b);
    });
    return out.slice(0, 1000);
  }
  function renderPaste() {
    const list = parsePaste($('#paste-in').value);
    $('#paste-sum').textContent = list.length ? `${list.length}권을 찾았어: ${list.slice(0, 4).map(b => b.title).join(', ')}${list.length > 4 ? ' …' : ''}` : '제목이 첫 칸에 오게 붙여 넣어 줘.';
    $('#paste-ok').disabled = !list.length;
  }
  $('#paste-in').addEventListener('input', renderPaste);
  $('#paste-ok').addEventListener('click', () => {
    if (visiting || inTown) return;
    const list = parsePaste($('#paste-in').value);
    list.forEach(x => {
      const where = firstFree() || 'desk';
      home.books.push({ id: uid(), n: ++home.seq, title: x.title, author: x.author, pages: x.pages, read: x.read || today(), color: 'auto', memo: '', rating: x.rating || 0,
        isbn: '', src: '', cover: '', reading: false, sec: 0, at: null, review: '', quotes: [], where, pos: nextPos(), sample: false, log: [] });
    });
    saveHome();
    dlgPaste.close();
    if (dlgLog.open) renderLog();
    render();
    slip({ text: `${list.length}권을 넣었어. 책장 앞쪽 빈칸부터 채웠어.` });
  });

  // 올해 목표: 올해 다 읽은 책(예시 포함) 대 목표. 다음 책이 들어갈 책장에 남은 칸을 비워 보여 준다(3D)
  function goalNow() {
    if (!home.goal) return null;
    const yr = String(new Date().getFullYear());
    const got = home.books.filter(b => !b.reading && String(b.read || '').startsWith(yr)).length;
    return { n: home.goal, got, left: Math.max(0, home.goal - got) };
  }
  const dlgGoal = $('#dlg-goal');
  function openGoal() {
    $('#goal-in').value = home.goal || '';
    $('#goal-year').textContent = `${new Date().getFullYear()}년`;
    dlgGoal.showModal();
    setTimeout(() => $('#goal-in').focus(), 30);
  }
  $('#goal-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = parseInt($('#goal-in').value, 10);
    home.goal = v > 0 && v <= 1000 ? v : 0;
    saveHome();
    dlgGoal.close();
    render();
    if (dlgLog.open) renderLog();
    const gl = goalNow();
    slip({ text: gl ? (gl.left ? `올해 ${gl.n}권. 책장에 남은 ${gl.left}칸을 비워 두고, 목표 칸에 리본을 달았어.` : `올해 ${gl.n}권, 벌써 다 채웠어.`) : '목표를 지웠어.' });
  });

  function readDays(s) {
    const set = new Set(Object.keys(s.days || {}).filter(k => s.days[k] > 0));
    s.books.forEach(b => { if (!b.reading && b.read) set.add(b.read); });
    return set;
  }
  function streakNow(set) {
    const d = new Date();
    if (!set.has(iso(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (set.has(iso(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function streakBest(set) {
    let best = 0, run = 0, prev = null;
    [...set].sort().forEach(k => {
      const t = noon(k);
      run = prev != null && Math.round((t - prev) / dayMs) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = t;
    });
    return best;
  }

  function renderGoal() {
    const gl = !visiting ? goalNow() : null;
    $('#t-goal').hidden = !!visiting;
    $('#t-goal-text').textContent = gl ? `올해 목표 ${num(gl.n)}권 중 ${num(gl.got)}권${gl.left ? `, ${num(gl.left)}권 남았어` : ', 다 채웠어'}` : '올해 몇 권 읽을지 정해 두면 책장에 남은 칸이 보여.';
    $('#t-goal-btn').textContent = gl ? '목표 바꾸기' : '목표 정하기';
    $('#t-goal-bar').style.setProperty('--k', gl ? Math.min(1, gl.got / gl.n) : 0);
    $('#t-goal-bar').hidden = !gl;
  }

  function renderTally(books, done) {
    $('#tally').hidden = !books.length;
    if (!books.length) return;
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const days = state.days || {};
    const pagesOf = list => list.reduce((s, b) => s + (b.pages || 0), 0);
    const inMonth = done.filter(b => b.read.startsWith(ym));
    const inYear = done.filter(b => b.read.startsWith(String(y)));
    const monthSec = Object.keys(days).filter(k => k.startsWith(ym)).reduce((s, k) => s + days[k], 0);
    const allSec = books.reduce((s, b) => s + (b.sec || 0), 0);
    const set = readDays(state);
    const run = streakNow(set), best = streakBest(set);
    const readToday = set.has(today());

    $('#t-month-h').textContent = `${m}월`;
    $('#t-month').textContent = `${num(inMonth.length)}권`;
    $('#t-month-sub').textContent = pagesOf(inMonth) ? `${num(pagesOf(inMonth))}쪽` : '';
    $('#t-year-h').textContent = `${y}년`;
    $('#t-year').textContent = `${num(inYear.length)}권`;
    $('#t-year-sub').textContent = pagesOf(inYear) ? `${num(pagesOf(inYear))}쪽` : '';
    $('#t-time-h').textContent = `${m}월 읽은 시간`;
    $('#t-time').textContent = monthSec ? span(monthSec) : '0분';
    $('#t-time-sub').textContent = allSec ? `모두 ${span(allSec)}` : '책 읽기로 재면 쌓여';
    $('#t-streak').textContent = `${num(run)}일`;
    $('#t-streak-sub').textContent = visiting ? (best ? `가장 길게 ${num(best)}일` : '')
      : readToday ? (best > run ? `가장 길게 ${num(best)}일` : '오늘도 읽었어')
      : `오늘 읽으면 ${num(run + 1)}일`;

    // 이번 달 날짜 칸: 읽은 날은 칠하고 오늘은 테를 두른다
    const last = new Date(y, m, 0).getDate();
    const box = $('#t-days');
    box.style.setProperty('--n', last);
    let count = 0;
    box.replaceChildren(...Array.from({ length: last }, (_, i) => {
      const k = `${ym}-${String(i + 1).padStart(2, '0')}`;
      const on = set.has(k);
      if (on) count++;
      const c = el('i', null);
      if (on) c.classList.add('is-on');
      if (k === today()) c.classList.add('is-today');
      return c;
    }));
    $('#t-days-cap').textContent = `${m}월에 읽은 날 ${num(count)}일 · 칠한 칸은 시간을 잰 날이나 책을 다 읽은 날이야.`;
  }

  function renderLog() {
    const books = [...state.books];
    const { key, dir } = logSort;
    books.sort((a, b) => {
      let r;
      if (key === 'title' || key === 'author') r = ko.compare(a[key], b[key]);
      else if (key === 'read') r = a.read < b.read ? -1 : a.read > b.read ? 1 : 0;
      else r = (a[key] || 0) - (b[key] || 0);
      return (r || a.n - b.n) * dir;
    });

    const done = books.filter(b => !b.reading);
    const pages = done.reduce((s, b) => s + (b.pages || 0), 0);
    const first = done.reduce((m, b) => (!m || b.read < m ? b.read : m), '');
    const secs = books.reduce((s, b) => s + (b.sec || 0), 0);
    const sum = [];
    if (done.length) sum.push(`읽은 책 ${num(done.length)}권${pages ? `, ${num(pages)}쪽` : ''}. 가장 먼저 다 읽은 날은 ${fmtDate(first)}.`);
    if (books.length > done.length) sum.push(`읽는 중인 책 ${num(books.length - done.length)}권.`);
    const todaySec = state.days ? state.days[today()] || 0 : 0;
    if (secs) sum.push(`잰 시간은 모두 ${span(secs)}${todaySec ? `, 오늘은 ${span(todaySec)}` : ''}.`);
    $('#log-sum').textContent = sum.join(' ');
    renderTally(books, done);
    renderGoal();
    renderWish();
    $('#log-empty').hidden = !!books.length;
    $('#log-wrap').hidden = !books.length;

    $$('#dlg-log th').forEach(th => {
      const b = $('button', th);
      if (b && b.dataset.sort === key) th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    });

    $('#log-body').replaceChildren(...books.map(b => el('tr', null,
      el('td', { class: 'no num' }, pad3(b.n)),
      el('td', null, el('button', { type: 'button', class: 'link', 'data-open': b.id }, b.title)),
      el('td', { class: 'num rate' }, b.rating ? `★ ${b.rating}` : '–'),
      el('td', { class: 'opt' }, b.author || '–'),
      el('td', { class: 'opt num' }, b.pages ? num(b.pages) : '–'),
      el('td', { class: 'num' }, b.sec ? span(b.sec) : '–'),
      el('td', { class: 'date' }, when(b)),
      el('td', { class: 'opt' }, placeName(b.where)))));

    const legend = $('#log-legend');
    const years = [...new Set(books.map(b => b.read.slice(0, 4)))].sort();
    legend.hidden = !years.length;
    legend.replaceChildren('책등 라벨의 색 띠는 다 읽은 해를 뜻해.', ...years.flatMap(y => {
      const chip = el('span', { class: 'log__band', 'aria-hidden': 'true' });
      chip.style.setProperty('--band', BANDS[+y % BANDS.length]);
      return [chip, y];
    }));
  }

  // 방 크기: 눌러서 미리 보고, 마음에 들면 그 크기로, 아니면 되돌리기(저절로 바뀌지 않는다)
  const SIZE_ORDER = ['s', 'm', 'l'];
  const SIZE_NAME = { s: '작은 방 · 7×6m', m: '보통 방 · 9×7m', l: '큰 방 · 12×9m' };
  let sizing = null; // 미리 보는 중이면 { from }
  function previewSize(dir) {
    if (visiting || inTown) return;
    const from = sizing ? sizing.from : state.room.size || 'm';
    const next = SIZE_ORDER[SIZE_ORDER.indexOf(state.room.size || 'm') + dir];
    if (!next) return;
    sizing = { from };
    state.room.size = next; // 아직 저장하지 않는다
    $('#dlg-decor').close();
    $('#sizebar-text').textContent = `${SIZE_NAME[next]} 미리 보는 중`;
    $('#sizebar').hidden = false;
    document.documentElement.classList.add('is-sizing');
    render();
  }
  function endSizing(keep) {
    if (!sizing) return;
    const from = sizing.from;
    sizing = null;
    $('#sizebar').hidden = true;
    document.documentElement.classList.remove('is-sizing');
    if (keep && state.room.size !== from) {
      save();
      slip({ text: `방을 ${SIZE_NAME[state.room.size].split(' · ')[0]}으로 바꿨어. 꾸미기에서 언제든 다시 바꿀 수 있어.` });
    } else {
      state.room.size = from;
      render();
      if (!keep) slip({ text: '방 크기를 되돌렸어.' });
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: `book-room-${today()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    if (!data || typeof data !== 'object' || !Array.isArray(data.books)) {
      await ask('이 파일은 읽을 수 없어', '여기서 "파일로 내보내기"로 받은 파일인지 확인해 줘. 지금 기록은 그대로 있어.', '알겠어', true);
      return;
    }
    const next = normalize(data);
    const ok = await ask('기록을 바꿀까?', `지금 있는 책 ${num(state.books.length)}권이 파일에 든 ${num(next.books.length)}권으로 바뀌어.`, '바꾸기');
    if (!ok) return;
    state = next;
    home = state;
    lastPos = state.books.reduce((m, b) => Math.max(m, b.pos), 0);
    save();
    applyPaint();
    render();
    renderLog();
  }

  /* ---------- 꾸미기 창 ---------- */

  const dlgDecor = $('#dlg-decor');

  function buildPaints() {
    const box = $('#sw-paint');
    PAINTS.forEach(p => {
      const chip = el('i');
      chip.style.setProperty('--p1', p.wall);
      chip.style.setProperty('--p2', '#c0915f');
      box.append(el('label', null, el('input', { type: 'radio', name: 'paint', value: p.id }), chip, p.name));
    });
  }

  function buildAvatars() {
    $('#sw-avatar').append(...AVATARS.map((key, i) => el('label', null,
      el('input', { type: 'radio', name: 'avatar', value: key, 'aria-label': `캐릭터 ${i + 1}` }),
      el('img', { src: `models/people/previews/character-${key}.png`, alt: '', width: 48, height: 48 }))));
  }

  function renderDecor() {
    $$('#sw-avatar input').forEach(i => { i.checked = i.value === state.room.avatar; });
    $$('input[name="light"]').forEach(i => { i.checked = i.value === (state.room.light || 'auto'); });
    const sz = state.room.size || 'm', si = SIZE_ORDER.indexOf(sz);
    $('#size-now').textContent = `지금: ${SIZE_NAME[sz]}`;
    $('#size-up').disabled = si >= SIZE_ORDER.length - 1;
    $('#size-down').disabled = si <= 0;
    $('#in-room-name').value = state.room.name;
    $$('#sw-paint input').forEach(i => { i.checked = i.value === state.room.paint; });
    $$('input[name="open"]').forEach(i => { i.checked = (i.value === 'yes') === !!state.room.open; });
    $('#caselist').replaceChildren(...state.cases.map(c => {
      const del = el('button', { type: 'button', class: 'btn btn--danger', 'data-case-del': c.id }, '치우기');
      del.disabled = state.cases.length === 1;
      return el('li', null,
        el('input', { value: c.name, maxlength: 20, 'aria-label': `${c.name} 이름`, 'data-case-name': c.id, autocomplete: 'off' }),
        el('span', { class: 'n' }, `${count(c.id)}/${CAP}`),
        del);
    }));
    $('[data-act="add-case"]', dlgDecor).disabled = state.cases.length >= 30;
  }

  async function removeCase(id) {
    const c = state.cases.find(c => c.id === id);
    if (!c || state.cases.length === 1) return;
    const n = count(id);
    if (n) {
      const ok = await ask('이 책장을 치울까?', `${c.name}에 꽂힌 책 ${n}권은 책상으로 옮겨져. 기록은 지워지지 않아.`, '치우기');
      if (!ok) return;
      inPlace(id).forEach(b => { b.where = 'desk'; b.pos = nextPos(); });
    }
    state.cases = state.cases.filter(c => c.id !== id);
    save();
    render();
    renderDecor();
  }

  /* ---------- 이벤트 ---------- */

  // 남의 집에서는 막는 것
  const EDITS = new Set(['add', 'sample', 'add-case', 'clear-sample', 'clear-all', 'focus-add', 'decor', 'export', 'edit-book', 'edit']);

  const ACTS = {
    add: () => openBook(null),
    log: () => { renderLog(); dlgLog.showModal(); },
    read: openRead,
    'read-pause': pauseRead,
    'read-stop': openStop,
    'read-open': () => { if (home.timer && !visiting && !inTown) openPages(home.timer.id); },
    decor: () => { renderDecor(); dlgDecor.showModal(); },
    sample: fillSample,
    'guide-next': guideNext,
    'guide-skip': () => endGuide(false),
    walk: () => goZone(null),
    act: () => { if (window.Room3D) window.Room3D.act(); },
    edit: () => { if (dlgDecor.open) dlgDecor.close(); if (window.Room3D) window.Room3D.edit(true); },
    rotate: () => { if (window.Room3D) window.Room3D.rotate(); },
    remove: () => { if (window.Room3D) window.Room3D.removePicked(); },
    shop: () => {
      const store = SHOP_OPEN && isOpen();
      $('#shop-tabs').hidden = !store;
      if (!store) $('#shop-tabs [data-tab="base"]').click(); // 닫혀 있으면 기본 가구만
      $('#dlg-shop').showModal();
    },
    'edit-done': () => { if (window.Room3D) window.Room3D.edit(false); },
    zoom: () => { if (window.Room3D) window.Room3D.zoom(); },
    view: () => { if (window.Room3D) window.Room3D.setView(window.Room3D.view === '3p' ? '1p' : '3p'); },
    sound: () => openSound(), // 위 카드의 스피커: 피아노와 주변 소리를 따로 켜고 끈다
    goal: openGoal,
    paste: () => { $('#paste-in').value = ''; renderPaste(); dlgPaste.showModal(); },
    'decor-edit': () => { $('#dlg-decor').close(); if (window.Room3D) window.Room3D.edit(true); },
    'decor-view': () => { $('#dlg-decor').close(); if (window.Room3D) window.Room3D.setView(window.Room3D.view === '3p' ? '1p' : '3p'); },
    town: () => (isOpen() ? goTown() : lockedDoor()),
    houses: () => { if (!isOpen()) { lockedDoor(); return; } renderTown(); dlgTown.showModal(); },
    'go-home': goHome,
    'size-up': () => previewSize(1),
    'size-down': () => previewSize(-1),
    'size-keep': () => endSizing(true),
    'size-back': () => endSizing(false),
    'edit-book': () => { const id = pagesId; dlgPages.close(); openBook(id); },
    'focus-prev': () => stepZone(-1),
    'focus-next': () => stepZone(1),
    'focus-add': () => openBook(null, focus),
    'add-case': addCase,
    export: exportFile,
    'clear-sample': () => {
      state.books = state.books.filter(b => !b.sample);
      save();
      render();
      slip({ text: '예시 책을 치웠어.' });
    },
    'clear-all': async () => {
      const ok = await ask('전부 지울까?', `책 ${num(state.books.length)}권과 책장 구성이 지워지고, 되돌릴 수 없어. 남겨 두려면 먼저 파일로 내보내 줘.`, '전부 지우기');
      if (!ok) return;
      state = fresh();
      home = state;
      lastPos = 0;
      save();
      applyPaint();
      render();
      renderLog();
    },
  };

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act], [data-go], [data-close], [data-open], [data-sort], [data-case-del], [data-visit], [data-quote-del], [data-shop]');
    if (!t) {
      // 창 바깥(어두운 곳)을 누르면 닫는다
      if (e.target instanceof HTMLDialogElement && e.target.id !== 'dlg-ask') e.target.close();
      return;
    }
    const d = t.dataset;
    if (d.close != null) t.closest('dialog').close();
    else if (d.act) {
      if (visiting && EDITS.has(d.act)) { slip({ text: visiting.mine ? '다락은 아직 꾸밀 수 없어. 1층에서 해 줘.' : '남의 집에서는 구경만 할 수 있어.' }); return; }
      if (ACTS[d.act]) ACTS[d.act]();
      // 안내가 가리키던 버튼을 직접 눌렀으면 다음으로
      const g = guideNow();
      if (d.act === 'decor' && g === 'decor') guideNext();
      else if (d.act === 'read' && g === 'read') endGuide(false);
    }
    else if (d.visit) visit(d.visit);
    else if (d.shop) { $('#dlg-shop').close(); if (window.Room3D) window.Room3D.addItem(d.shop); }
    else if (d.quoteDel) {
      const b = state.books.find(b => b.id === pagesId);
      if (!b || visiting) return;
      b.quotes.splice(+d.quoteDel, 1);
      save();
      renderQuotes(b);
    }
    else if (d.go) goZone(d.go);
    else if (d.open) { dlgLog.close(); openPages(d.open); }
    else if (d.sort) {
      logSort = { key: d.sort, dir: logSort.key === d.sort ? -logSort.dir : 1 };
      renderLog();
    }
    else if (d.caseDel) removeCase(d.caseDel);
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'focus-sort') {
      const c = state.cases.find(c => c.id === focus);
      if (!c || visiting) return;
      c.sort = t.value;
      save();
      render();
    } else if (t.name === 'paint') {
      state.room.paint = t.value;
      save();
      applyPaint();
      render();
    } else if (t.name === 'light' || t.name === 'size') {
      state.room[t.name] = t.value;
      save();
      render();
    } else if (t.name === 'avatar') {
      state.room.avatar = t.value;
      save();
      if (window.Room3D) window.Room3D.setAvatar(t.value);
    } else if (t.name === 'open') {
      state.room.open = t.value === 'yes';
      save();
    } else if (t.dataset.caseName) {
      const c = state.cases.find(c => c.id === t.dataset.caseName);
      if (!c) return;
      c.name = t.value.trim().slice(0, 20) || c.name;
      t.value = c.name;
      save();
      render();
    } else if (t.id === 'in-import') {
      if (t.files[0]) importFile(t.files[0]);
      t.value = '';
    }
  });

  $('#in-room-name').addEventListener('input', e => {
    state.room.name = e.target.value.trim().slice(0, 20) || '내 방';
    save();
    $('#room-name').textContent = state.room.name;
  });

  form.addEventListener('submit', e => { e.preventDefault(); submitBook(false); });
  form.addEventListener('input', e => {
    if (e.target === F('title') && e.target.value.trim()) setTitleError(false);
    if (e.target === F('reading')) { // 읽는 중인 책은 다 읽은 날이 없고, 책상에 올려 둔다
      F('read').disabled = e.target.checked;
      if (e.target.checked && !editing) F('where').value = 'desk';
    }
    updatePreview();
  });
  $('#book-again').addEventListener('click', () => submitBook(true));
  $('#book-prev').addEventListener('click', () => stepBook(-1));
  $('#book-next').addEventListener('click', () => stepBook(1));
  dlgBook.addEventListener('close', () => { editing = null; });

  $('#book-move').addEventListener('click', () => {
    const b = editing;
    if (!b) return;
    const to = b.where === 'desk' ? firstFree() : 'desk';
    if (!to) return;
    b.where = to;
    b.pos = nextPos();
    save();
    dlgBook.close();
    render(new Map([[b.id, 120]]));
    goZone(to);
    slip({ no: pad3(b.n), band: spec(b).band, text: to === 'desk' ? `${b.title}, 책상으로 뺐어.` : `${b.title}, ${placeName(to)}에 꽂았어.` });
  });

  $('#book-del').addEventListener('click', async () => {
    const b = editing;
    if (!b) return;
    const ok = await ask('기록에서 지울까?', `${b.title}의 기록이 지워지고, 되돌릴 수 없어. 책장에서만 빼려면 "책상으로 빼기"를 써 줘.`, '지우기');
    if (!ok) return;
    state.books = state.books.filter(x => x.id !== b.id);
    save();
    dlgBook.close();
    render();
    slip({ text: `${b.title}, 기록에서 지웠어.` });
  });

  // Esc: 가까이 보던 자리에서 물러난다
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && focus && !$('dialog[open]')) goZone(null);
  });

  // 별 다섯 개 받침대에 서는 책: 별 다섯 개를 준 책 가운데 가장 최근에 다 읽은 한 권
  function standBook(s = state) {
    return s.books.filter(b => b.rating === 5 && !b.reading)
      .sort((x, y) => String(y.read || '').localeCompare(String(x.read || '')) || y.n - x.n)[0] || null;
  }

  // 3D 방(room3d.js)이 읽어 가는 것
  window.BookRoom = {
    CAP, ROW, ROWS, PILE, PAINTS, CATALOG, CLOTHS, pad3, spec, shown, inPlace,
    stand: () => standBook(),
    get state() { return state; },
    get visiting() { return !!visiting; },
    get avatar() { return home.room.avatar; },
    // 지금 이 방에서 책 읽는 다른 사람들(예시 이웃 집에만 있다)
    get readers() { return state.readers || []; },
    // 예시 집의 꾸밈 테마('library' 끝판왕 서재). 내 방은 늘 null
    get theme() { return state.theme || null; },
    // 마을 도서관이면 그 층({ n, name, labels, lounge })
    get floor() { return state.floor || null; },
    // 내 방의 올해 목표: 남은 칸을 비워 둘 책장(다음 책이 들어갈 곳)
    get goal() { if (visiting || inTown) return null; const g = goalNow(); return g && g.left ? { ...g, caseId: firstFree() } : null; },
    // 확인용: 배경 소리 상태(피아노가 실제로 도는지)
    get sound() { return audio ? { pref, ctx: audio.ctx.state, paused: audio.el.paused, at: +audio.el.currentTime.toFixed(1), ready: audio.el.readyState, err: audio.el.error && audio.el.error.code, music: +audio.musicG.gain.value.toFixed(2), amb: +audio.ambG.gain.value.toFixed(2) } : { pref }; },
    // 내 방 왼쪽 벽 계단 문(2층 다락): 열렸나, 몇 권에 열리나. 내 방이 아니면 null
    get attic() { return visiting || inTown || state.theme ? null : { open: myBooks() >= ATTIC_AT, need: ATTIC_AT }; },
    // 내가 읽은 시간 모두(초). 마을의 내 집 앞 나무가 이만큼 자란다
    get totalSec() { return home.books.reduce((a, b) => a + (b.sec || 0), 0); },
    // 내 방 책상 옆 읽고 싶은 책 더미(내 방만)
    get wish() { return visiting || inTown ? [] : home.wish.map(w => ({ title: w.title, author: w.author, pages: w.pages, read: w.added, color: 'auto' })); },
    // 내 방 책상의 탁상 달력: 이번 달 읽은 날
    get month() {
      if (visiting || inTown) return null;
      const d = new Date(), y = d.getFullYear(), m = d.getMonth(), pre = `${y}-${String(m + 1).padStart(2, '0')}-`;
      const days = [...readDays(home)].filter(k => k.startsWith(pre)).map(k => +k.slice(8));
      return { y, m, days, today: d.getDate() };
    },
    // 내가 재고 있는 읽는 시간(초). 재는 게 없으면 null
    get readSec() { return home.timer ? timerSec() : null; },
    // 마을에 서 있는 집들. 내 집은 가운데쯤에 둔다.
    get houses() {
      const mine = { id: 'me', name: home.room.name, open: true, mine: true, paint: home.room.paint };
      const rest = NEIGHBORS.map(n => ({ id: n.id, name: n.name, open: n.open, paint: n.paint || 'jade' }));
      return [rest[0], mine, ...rest.slice(1)];
    },
  };

  /* ---------- 시작 ---------- */

  $('#focus-sort').append(...SORTS.map(([v, t]) => el('option', { value: v }, t)));
  $('[data-act="sample"]').textContent = `예시 ${SAMPLE.length}권으로 채워 보기`;
  buildSwatches();
  buildPaints();
  buildAvatars();
  // 가구 들이기 창: 기본 가구와 상점을 탭으로 나누고, 종류별로 묶어 보여 준다
  const fillShop = (box, items) => [...new Set(items.map(c => c.group))].forEach(group => {
    box.append(el('h3', null, group), el('div', { class: 'shop__grid' },
      ...items.filter(c => c.group === group).map(c => el('button', { type: 'button', 'data-shop': c.k },
        el('img', { src: `models/furn/thumbs/${c.k}.png`, alt: '', loading: 'lazy' }), el('span', null, c.name)))));
  });
  fillShop($('#shop'), CATALOG.filter(c => !c.shop));
  fillShop($('#shop-more'), CATALOG.filter(c => c.shop));
  $('#shop-tabs').hidden = !SHOP_OPEN;
  $$('#shop-tabs [data-tab]').forEach(tab => tab.addEventListener('click', () => {
    const more = tab.dataset.tab === 'more';
    $$('#shop-tabs [data-tab]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    $('#shop-base').hidden = more;
    $('#shop-store').hidden = !more;
  }));
  // 주소 끝 ?house=n4 처럼 오면 그 예시 집으로 바로 들어간다(마을이 아직 잠겨 있어도 구경용 링크로 보여 줄 수 있게)
  const wantHouse = (() => { try { return new URLSearchParams(location.search).get('house'); } catch (e) { return null; } })();
  const wantFloor = /^n5-([1-5])$/.exec(wantHouse || '');
  if (wantHouse && (wantFloor || NEIGHBORS.some(n => n.id === wantHouse && n.open))) {
    let tries = 0;
    const tryVisit = () => { if (window.Room3D) (wantFloor ? goFloor(+wantFloor[1]) : visit(wantHouse)); else if (++tries < 60) setTimeout(tryVisit, 100); };
    setTimeout(tryVisit, 0);
  }
  $('#build').textContent = `판 ${window.BUILD || '-'}`; // 어느 판을 보고 있는지(예전 파일이 남았는지 가릴 때)
  applyPaint();
  render();
})();
