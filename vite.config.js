import tailwind from '@tailwindcss/vite'
export default {plugins:[tailwind()],server:{proxy:{'/api':'http://localhost:4000'}}}
