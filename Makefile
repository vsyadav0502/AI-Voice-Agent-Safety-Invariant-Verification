.PHONY: install build test run docker-build docker-run

install:
	npm ci || npm install

build:
	npm run build

test:
	npm test

run:
	npm run run

docker-build:
	docker build -t yubi-voice-safety-p4 .

docker-run: docker-build
	docker run --rm yubi-voice-safety-p4
