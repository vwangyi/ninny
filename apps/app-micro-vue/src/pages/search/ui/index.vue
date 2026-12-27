<script setup lang="ts">
import NavBar from './NavBar.vue';
import { setFavicon, setEmojiFavicon } from '@ninny/utils';
import Logo from './logo.svg';
import HInput from './h-input.vue';
import SearchBox from './SearchBox.vue';
import Tiles from './tiles.vue';
import LogoSvg from './LogoSvg.vue';
import { ref, onMounted, useTemplateRef } from 'vue';
import { useSearchStore } from '@/pages/search/model/search';
import { bgc } from '@ninny/utils';

console.log('SearchBox', SearchBox);
const searchStore = useSearchStore();

const navBarRef = useTemplateRef('navBarRef');

onMounted(() => {
  document.title = 'Search';
  setFavicon(Logo);
  searchStore.updateLinks();
});

function handleEnter() {
  searchStore.handleSearch(searchStore.keyword);
  searchStore.updateKeyword('');
}
const a = ref('bj');

const data = ref([
  { title: '简历', path: '/resume' },
  { title: '消息', path: '/messages' },
  { title: '游戏', path: '/games' },
  { title: '商城', path: '/store' },
  { title: '代办', path: '/tasks' },
  // { title: '登录', path: '/login' },
  { title: '后台', path: '/admin' },
  { title: 'ERP', path: '/erp' },
  { title: '柜面', path: '/teller' },
]);
</script>

<template>
  <div class="search">
    <div
      class="content"
      :style="{}"
    >
      <LogoSvg />
      <SearchBox
        :keyword="searchStore.keyword"
        @update-keyword="v => searchStore.updateKeyword(v)"
        @handle-enter="handleEnter"
      />
    </div>
    <Tiles :list="data"></Tiles>
  </div>
</template>

<style lang="scss" scoped>
.search {
  position: relative;
  width: 100vw;
  height: 100vh;
  background-color: #22242a; /* 暗色背景色 */
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
}

.content {
  width: 100%;
  height: auto;
  margin-bottom: 40px; //  calc((100vh - 50vh)); // - (92px + 16px + 50px)
  margin-top: calc((100vh - 50vh - 60px - (92px + 16px + 50px) * 1.2));
  /* background-color: v-bind('bgc().backgroundColor'); */
}
</style>
