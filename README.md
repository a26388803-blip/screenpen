# ScreenPen

A menu bar app for macOS that lets you draw on top of any window, built for explaining price action live.

![Candles, a support zone and a level drawn with ScreenPen](docs/preview.png)

## Features

- **Candlestick tool:** candles snap to evenly spaced columns, with a light crosshair
- **Linked candles:** each candle opens at the previous close (can be switched off for gaps)
- **Horizontal levels and zones** for support, resistance, supply and demand
- **Blackboard:** a solid black background for one screen
- Pen, vanishing pen, line, arrow, rectangles, move, eraser, undo and redo
- Multiple displays, and click-through when you want to use the apps underneath

## Shortcuts

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| C | Candle | P / V | Pen / vanishing pen |
| H | Horizontal line | L / A / R | Line / arrow / rectangle |
| Z | Zone | E | Eraser |
| M | Move | S or right-click | Select |
| B | Blackboard | Cmd+Shift+D | Start or stop |

## Run it

Requires [Node.js](https://nodejs.org).

```bash
npm install
npm start          # run from source
npm run build      # build ScreenPen.app (Intel) into dist/mac
```

The build is not code signed or notarized.

## Built with

Electron and the HTML canvas.

