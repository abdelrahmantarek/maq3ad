import '../styles/picker.css';
import './standalone.css';
import { startApp } from './app';

const container = document.getElementById('app');
if (container) startApp(container);
