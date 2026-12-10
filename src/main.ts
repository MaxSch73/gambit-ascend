import { mount } from 'svelte';
import App from './App.svelte';
import UpdateToast from './lib/UpdateToast.svelte';
import './app.css';
import { initTelemetry } from './lib/telemetry';

initTelemetry();
mount(App, { target: document.getElementById('app')! });
mount(UpdateToast, { target: document.body });
