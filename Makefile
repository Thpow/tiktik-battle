.PHONY: install generate docker-build docker-run clean help

# Default target
help:
	@echo "TikTok Battle Video Generator"
	@echo ""
	@echo "Commands:"
	@echo "  make install       - Install dependencies"
	@echo "  make generate      - Generate 1000 battles and render best one"
	@echo "  make docker-build  - Build Docker image"
	@echo "  make docker-run    - Run in Docker container"
	@echo "  make clean         - Clean output directory"
	@echo ""

# Install dependencies
install:
	npm install

# Generate 1000 battles and render the best one
generate:
	node src/index.js

# Docker commands
docker-build:
	docker build -t tiktikbattle .

docker-run:
	docker run -v $(PWD)/output:/app/output tiktikbattle

# Clean output
clean:
	rm -rf output/frames/*
	rm -rf output/videos/*
	rm -rf output/battles/*
