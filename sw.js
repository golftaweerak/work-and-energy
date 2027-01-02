importScripts('./share/sw-core.js');

const CACHE_PREFIX = 'work-and-energy-';
const CACHE_NAME = 'work-and-energy-v37';

self.GGieSwCore.initLabServiceWorker({
  cachePrefix: CACHE_PREFIX,
  cacheName: CACHE_NAME,
  shareBase: './share/',
  labUrls: [
    './',
    './index.html',
    './manifest.webmanifest',
    './styles/main.css',
    './assets/icon.svg',
    './js/core/math-render.js',
    './js/core/physics-work.js',
    './js/core/physics-spring-incline.js',
    './js/core/physics-coaster.js',
    './js/core/physics-power.js',
    './js/core/scenarios.js',
    './js/core/missions.js',
    './js/render/pbr-lab-engine.js',
    './js/render/mode1-work.js',
    './js/render/mode2-spring-incline.js',
    './js/render/mode3-coaster.js',
    './js/render/mode4-power.js',
    './js/render/diagram-2d.js',
    './js/render/mini-chart.js',
    './js/render/charts.js',
    './js/app.js',
    './share/realworld/trajectory-ribbons-3d.js'
  ]
});
