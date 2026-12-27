<script setup lang="ts">
defineProps<{ list: unknown[] }>();
</script>
<template>
  <div class="tiles">
    <div
      v-for="(item, i) in list"
      :key="i"
      class="tile"
      :title="item.title"
    >
      <div class="tile-icon"></div>
      <div class="tile-title ellipsis">
        {{ item.title }}
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
$w: 112px;
.tiles {
  display: flex;
  flex-direction: row;
  justify-content: flex-start;
  flex-wrap: wrap;
  width: calc($w * 4);
  height: calc($w * 2);
}
.tile {
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
  width: $w;
  height: $w;
  padding: 8px;
  cursor: pointer;
}

.tile:hover {
  background-color: rgba(255, 255, 255, 0.1);
}

.tile-icon {
  //   align-items: center;
  //   background-color: var(--tile-background-color);
  //
  //   display: flex;
  //   flex-shrink: 0;
  //   height: var(--icon-size);
  //   justify-content: center;
  //   margin-top: var(--most-visited-icon-margin-top, 16px);
  //   width: var(--icon-size);
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background-color: #282828;
}

.tile-title {
  max-width: 100%;
  width: auto;
  color: rgba(232, 234, 237, 1);
  font-size: 12px;
}
</style>
