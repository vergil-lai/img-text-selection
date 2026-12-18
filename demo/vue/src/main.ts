import { createApp } from 'vue'
import { createImgTextSelectionPlugin } from 'img-text-selection/vue'
import 'img-text-selection/style.css'
import App from './App.vue'
import './style.css'

createApp(App)
    .use(createImgTextSelectionPlugin())
    .mount('#app')
