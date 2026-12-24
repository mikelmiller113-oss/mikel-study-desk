export const scenes = [
  {
    id: "snow",
    name: "雪林",
    file: "winter-snow.jpg",
    width: 1260,
    height: 947,
    shade: 0.035,
  },
  {
    id: "glacier",
    name: "冰川湖",
    file: "glacier-lake.jpg",
    width: 554,
    height: 554,
    shade: 0.28,
  },
  {
    id: "mountain",
    name: "暮色雪山",
    file: "dusk-mountain.jpg",
    width: 609,
    height: 458,
    shade: 0.08,
  },
  {
    id: "stars",
    name: "星空岩谷",
    file: "starry-rocks.jpg",
    width: 1620,
    height: 1080,
    shade: 0.1,
  },
];
export function getScene(id) {
  return scenes.find((scene) => scene.id === id) || scenes[0];
}
export function sceneUrl(scene) {
  return `./${scene.file}`;
}
export function coverScene(scene, width, height, left = 0, top = 0) {
  const scale = Math.max(width / scene.width, height / scene.height);
  const w = scene.width * scale,
    h = scene.height * scale;
  return {
    width: w,
    height: h,
    x: (width - w) / 2 - left,
    y: (height - h) / 2 - top,
  };
}

export function sceneBackground(scene) {
  const shade = `rgba(3,16,30,${scene.shade})`;
  return `linear-gradient(${shade}, ${shade}), url("${sceneUrl(scene)}")`;
}
