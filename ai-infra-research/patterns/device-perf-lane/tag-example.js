const tagPreview = document.querySelector('#tag-preview');
const matmul = PtoOpIcons.find(icon => icon.id === 'matmul');
const tagExample = DevicePerfLaneTag.create({
  label: 'qr_hadamard_matmul',
  feature: 'imbalance',
  iconPath: matmul.path
});
tagPreview.setAttribute('viewBox', `0 0 ${tagExample.width} ${tagExample.height}`);
tagPreview.setAttribute('width', tagExample.width * 2);
tagPreview.setAttribute('height', tagExample.height * 2);
tagPreview.append(tagExample.element);
