import { mount } from 'svelte';
import App from './App.svelte';
import UpdateToast from './lib/UpdateToast.svelte';
import './app.css';

mount(App, { target: document.getElementById('app')! });
mount(UpdateToast, { target: document.body });
