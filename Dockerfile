# Multi-stage build for smaller image size
FROM node:20-alpine AS builder

# Install build dependencies for canvas
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    cairo-dev \
    jpeg-dev \
    pango-dev \
    giflib-dev \
    pixman-dev

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Production stage
FROM node:20-alpine

# Install runtime dependencies and FFmpeg
RUN apk add --no-cache \
    cairo \
    jpeg \
    pango \
    giflib \
    pixman \
    ffmpeg \
    font-noto \
    font-noto-cjk \
    font-noto-emoji \
    && fc-cache -f

# Create app directory
WORKDIR /app

# Copy built node_modules from builder
COPY --from=builder /app/node_modules ./node_modules

# Copy application code
COPY package*.json ./
COPY src ./src

# Create output directory
RUN mkdir -p output/frames output/videos output/battles

# Make the CLI executable
RUN chmod +x src/index.js

# Set up volume for output
VOLUME ["/app/output"]

# Default command
CMD ["node", "src/index.js", "generate", "--target", "0.75", "--num-battles", "100"]
