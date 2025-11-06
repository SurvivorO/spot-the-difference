# Spot the Difference Game

A browser-based "Spot the Difference" game built with vanilla HTML, CSS, and JavaScript. Features multiple levels, a visual level editor, and JSON-based configuration.

## 🎮 Features

- **Multiple Levels**: 3 pre-configured levels with unique challenges
- **Visual Level Editor**: Create custom levels with a drag-to-draw interface
- **JSON Configuration**: Easily add or modify levels by editing JSON files
- **Timer System**: Countdown timer adds urgency to gameplay
- **Score Tracking**: Earn points for each difference found
- **Responsive Highlights**: Visual feedback on clicks with highlight boxes
- **Hint System**: Toggle to show all difference locations

## 🚀 Live Demo

[Play the game here](https://spot-the-difference-peach.vercel.app/?level=level1)

## 📁 Project Structure

```
SpotDifference/
├── src/
│   ├── index.html          # Main game page
│   ├── settings.html       # Level editor page
│   ├── css/
│   │   ├── styles.css      # Game styles
│   │   └── settings.css    # Editor styles
│   ├── js/
│   │   ├── app.js          # Game logic
│   │   └── editor.js       # Level editor logic
│   ├── data/
│   │   └── levels/         # Level JSON files
│   │       ├── level1.json
│   │       ├── level2.json
│   │       └── level3.json
│   └── assets/             # Game images
└── README.md
```

## 🎯 How to Play

1. Open the game in your browser
2. Select a level from the dropdown menu
3. Click the **PLAY** button to start the timer
4. Click on differences you spot between the two images
5. Find all differences before time runs out!
6. Check **Show hotspots** to see all difference locations (for testing)

## 🛠️ Level Editor

Create custom levels using the visual editor:

1. Navigate to `settings.html`
2. Upload left and right images
3. Draw bounding boxes on differences (drag on left image)
4. Export as JSON
5. Save to `src/data/levels/` and add to level selector

### JSON Format

```json
{
  "gameTitle": "Level Name",
  "timeLimitSeconds": 45,
  "images": {
    "image1": "assets/img1.jpg",
    "image2": "assets/img2.jpg"
  },
  "differences": [
    { "x": 0.15, "y": 0.25, "width": 0.08, "height": 0.12 }
  ]
}
```

**Note**: Coordinates are relative (0-1 range) so levels work with any image size.

## 🚀 Local Development

### Prerequisites
- A local web server (Python, Node.js, or VS Code Live Server)

### Setup

1. Clone the repository:
```bash
git clone https://github.com/yourusername/spot-the-difference.git
cd spot-the-difference
```

2. Start a local server:

**Using Python:**
```bash
cd src
python -m http.server 8000
```

**Using Node.js (http-server):**
```bash
cd src
npx http-server -p 8000
```

**Using VS Code:**
- Install "Live Server" extension
- Right-click `src/index.html` → "Open with Live Server"

3. Open `http://localhost:8000` in your browser

## 📦 Deployment

### Vercel (Recommended)

1. Install Vercel CLI:
```bash
npm install -g vercel
```

2. Deploy:
```bash
vercel
```

3. Follow the prompts and select the `src` folder as root

### GitHub Pages

1. Push to GitHub
2. Go to repository Settings → Pages
3. Select branch and `/src` folder
4. Save and wait for deployment

## 🎨 Customization

### Adding New Levels

1. Create level JSON in `src/data/levels/levelX.json`
2. Add option to level selector in `index.html`:
```html
<option value="levelX">Level X — Name</option>
```
3. Update `app.js` allowed levels array:
```javascript
const allowed = ['level1', 'level2', 'level3', 'levelX'];
```

### Styling

- Edit `src/css/styles.css` for game appearance
- Edit `src/css/settings.css` for editor appearance
- Colors, fonts, and layout can be customized

## 🧪 Testing

- Use **Show hotspots** checkbox to verify difference locations
- Test with different image sizes and aspect ratios
- Verify timer countdown and completion messages
- Test level switching and play button reset

## 🐛 Known Issues

- Fixed aspect ratio may crop some images
- Mobile layout needs optimization
- No audio feedback (feature to be added)

## 📝 License

This project was created as a recruitment assignment for Eklavya.

## 👤 Author

Harshit

## 🙏 Acknowledgments

- Built with vanilla JavaScript (no frameworks)
- Image assets can be replaced with your own
- Inspired by classic spot-the-difference puzzles
