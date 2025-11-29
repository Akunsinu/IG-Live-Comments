# 🎨 Icon Setup Instructions

Your browser should have opened **generate-icon.html** automatically. If not, open it manually.

## Quick Steps:

1. **The HTML file should be open in your browser**
   - You'll see three icon previews (16x16, 48x48, 128x128)

2. **Download each icon:**
   - Click "Download 16x16" and save as `icon16.png` in the `icons/` folder
   - Click "Download 48x48" and save as `icon48.png` in the `icons/` folder
   - Click "Download 128x128" and save as `icon128.png` in the `icons/` folder

3. **Verify the files:**
   - Check that you have these files:
     ```
     icons/
       ├── icon16.png
       ├── icon48.png
       └── icon128.png
     ```

4. **Reload the extension:**
   - Go to `chrome://extensions`
   - Click the reload button on the Instagram Live Comment Capture extension
   - You should now see the new icon!

## 🎨 Icon Design

The icon features:
- **Instagram gradient** background (purple to pink)
- **Chat bubble** representing comments
- **Live indicator** (red dot) showing it's for live streams
- Modern, clean design that matches Instagram's style

## Alternative: SVG Icons

If you prefer SVG icons, they're already generated in the `icons/` folder:
- `icons/icon16.svg`
- `icons/icon48.svg`
- `icons/icon128.svg`

Chrome extensions require PNG format, but you can use these SVGs for other purposes.

---

**Need help?** If the HTML method doesn't work, you can:
- Install Pillow: `pip3 install Pillow`
- Run: `python3 generate-icons.py`
