// NYC DOT St George weekday morning departures, 06:00 to 10:30 inclusive.
// https://www.nyc.gov/html/dot/html/ferrybus/siferryschedule.shtml
export const ferry={
  times:[360,380,400,420,435,450,465,480,495,510,525,540,570,600,630],
  from:360,until:540,width:45,k:2,locked:[]
};

// Synthetic examples. 24:00 and later are the following morning.
export const uneven={
  times:[420,425,432,449,455,468,473,492,500,508,520,526,535,550,560,571],
  from:423,until:543,width:38,k:3,locked:[473]
};
export const night={
  times:[1380,1400,1415,1435,1450,1460,1480,1505,1520,1540],
  from:1390,until:1510,width:50,k:2,locked:[1450]
};
