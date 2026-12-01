# 3D-вид на 17 столов и перестановка 5/16

1 декабря 2026. Обновлён именно растровый 3D-рендер существующего зала:
редактируемой сцены .blend/.glb в проекте нет.

## Результат

- Исходник: `src/assets/source/hall3d-17.png`, 869×1810, прозрачный PNG.
- Веб-копии: `src/assets/img/hall3d-640.{avif,webp}` и `hall3d-869.{avif,webp}`.
- Воспроизводимая подготовка копий: `node scripts/build-hall3d.mjs`.
- Копии не увеличиваются; srcset соответствует настоящей ширине файлов.
- Чистый контур помещения задаётся clip-path изображения в UI. Исходный PNG сохраняется без ручной перерисовки.
- 17 зон выбора соответствуют 17 видимым столам. Номера рисует сайт, а не bitmap.
- Ряды от дальней стены к зрителю: 15/17; 14/13; 12/11; 10/4/9; 1; 2; 8/3/5; 7/6/16.
- №5 и №16 переставлены по просьбе клиента в обеих схемах. Нумерация стульев
  переезжает вместе со столом, ключи броней не переименовываются.
- Цены следуют номерам (отдельно подтверждено): №5 — 15 000 ₽, №16 — 17 000 ₽.
- Старый рендер имел 14 столов; в новом добавлены 8, 16, 17, чтобы совпали все 17 номеров.
- Исходная фотография `Зал 1.jpg` не изменялась. Серверный обработчик и состояние броней этой правкой не изменяются.

## Генерация

Использован встроенный Imagegen, не CLI/API. Два прохода: компоновка по
актуальной схеме на 17 столов, затем сохранение компоновки и чистка контура.
При перестановке 5/16 bitmap не требовал новых подписей: номера накладываются
кодом и привязаны к новым координатам в `src/data/seating.ts`.

Первый prompt:

> Edit the existing portrait cutaway 3D banquet hall to have EXACTLY 17 round
> dining tables positioned as in the authoritative numbered floor plan. Preserve
> cream classical walls, wood flooring, grey stage, high oblique camera, white
> chairs, white tablecloths, place settings, green centerpieces, architecture,
> materials and lighting. Row inventory from back to front: 15/17; 14/13; 12/11;
> 10/4/9; 1 with stage right; 2 with the same stage right; 8/3/16; 7/6/5.
> Each table has eight chairs. Keep open sectors from the plan. Table16 below
> the stage, never on it. No numbers, labels, UI, status discs or colored fills.
> Full room visible, transparent exterior, sharp production-quality render.

Финальный prompt:

> Precise production cleanup and high-resolution rerender of this same approved
> 17-table 3D hall. Keep exactly the same room, all 17 tables, all chairs, camera,
> layout, flooring, architecture, materials, lighting and stage. Change only
> cutout boundary quality and output resolution. Remove detached white specks,
> fringe and floating pixels outside the wall silhouette. Exterior transparent.
> No furniture added, removed or moved; no text/numbers/status discs/UI. Request
> 1536 by 3200 PNG. Preserve rows 2,2,2,3,1,1,3,3 and the single stage beside the
> two single-table rows. Full-room transparent architectural cutaway.

Фактически инструмент вернул 869×1810. Размер не выдаётся за запрошенный;
пропорции и реальные размеры записаны в `hall3d-meta.json`.

## Проверки

`npm run build`, `npm run test:seating`, `npm test --prefix server`.
Геометрия старых 14 столов закреплена отпечатком; для согласованной перестановки
5/16 заданы явные ожидаемые позиции. Общее количество — 136 мест.
Критические проверки интерфейса выполняются с подменой всех запросов функции:
настоящие тестовые заявки в Telegram не отправляются.
