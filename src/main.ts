import { mountOpenScienceApp } from './overlay/app.js';

const root = document.getElementById('app');
if (root) {
  mountOpenScienceApp(root);
}
