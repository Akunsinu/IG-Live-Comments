#!/usr/bin/env python3

"""
Generate PNG icons for Instagram Live Comment Capture extension
"""

try:
    from PIL import Image, ImageDraw
    import math
except ImportError:
    print("Error: PIL/Pillow is required. Install with: pip3 install Pillow")
    exit(1)

def draw_icon(size):
    """Draw icon at specified size"""
    # Create image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Instagram gradient colors (simplified to solid color for simplicity)
    gradient_color = (193, 53, 132)  # Instagram pink

    # Draw rounded rectangle background
    radius = int(size * 0.2)
    draw.rounded_rectangle([(0, 0), (size-1, size-1)], radius=radius, fill=gradient_color)

    # Chat bubble parameters
    bubble_size = size * 0.5
    bubble_x = size * 0.25
    bubble_y = size * 0.2

    # Draw chat bubble (rounded rectangle)
    bubble_radius = int(size * 0.08)
    draw.rounded_rectangle(
        [(bubble_x, bubble_y), (bubble_x + bubble_size, bubble_y + bubble_size * 0.7)],
        radius=bubble_radius,
        fill='white'
    )

    # Draw bubble tail (triangle)
    tail_points = [
        (bubble_x + bubble_size * 0.2, bubble_y + bubble_size * 0.7),
        (bubble_x + bubble_size * 0.15, bubble_y + bubble_size * 0.9),
        (bubble_x + bubble_size * 0.35, bubble_y + bubble_size * 0.7)
    ]
    draw.polygon(tail_points, fill='white')

    # Draw dots inside bubble (representing text)
    dot_radius = int(size * 0.03)
    dot_y = bubble_y + bubble_size * 0.35

    for x_mult in [0.25, 0.5, 0.75]:
        dot_x = bubble_x + bubble_size * x_mult
        draw.ellipse(
            [(dot_x - dot_radius, dot_y - dot_radius),
             (dot_x + dot_radius, dot_y + dot_radius)],
            fill=(131, 58, 180)  # Purple
        )

    # Draw live indicator
    live_dot_size = int(size * 0.15)
    live_dot_x = size * 0.7
    live_dot_y = size * 0.75

    # Outer glow
    glow_size = int(live_dot_size * 1.2)
    draw.ellipse(
        [(live_dot_x - glow_size, live_dot_y - glow_size),
         (live_dot_x + glow_size, live_dot_y + glow_size)],
        fill=(255, 68, 68, 80)  # Red with transparency
    )

    # Inner dot
    draw.ellipse(
        [(live_dot_x - live_dot_size, live_dot_y - live_dot_size),
         (live_dot_x + live_dot_size, live_dot_y + live_dot_size)],
        fill=(255, 68, 68),
        outline='white',
        width=max(1, int(size * 0.02))
    )

    return img

def main():
    sizes = [16, 48, 128]

    for size in sizes:
        img = draw_icon(size)
        filename = f'icons/icon{size}.png'
        img.save(filename, 'PNG')
        print(f'✓ Generated {filename}')

    print('\n✅ All icon PNG files created successfully!')
    print('   Icons are in the icons/ directory')

if __name__ == '__main__':
    main()
