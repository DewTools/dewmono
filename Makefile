JOBS ?= 3
PYTHON := font/.venv/bin/python

.PHONY: build fonts check browser

build: fonts
	npm ci --prefix landingpage
	npm --prefix landingpage run build

fonts:
	uv sync --project font --locked --python 3.12
	$(PYTHON) -m unittest discover -s font/tests
ifneq ($(PREBUILT_FONTS),1)
	$(PYTHON) font/scripts/build.py all --jobs $(JOBS)
endif
	$(PYTHON) font/scripts/validate.py
	$(PYTHON) font/scripts/nerd.py --jobs $(JOBS)
	$(PYTHON) font/scripts/validate.py --nerd
	$(PYTHON) font/scripts/package.py

check: build
	$(MAKE) cli-check
	$(PYTHON) font/scripts/check_collection.py
	npm --prefix landingpage test
	npm --prefix landingpage run deploy:check

browser:
	npm ci --prefix font/tests/browser --ignore-scripts
	node font/tests/browser/check.mjs
	node font/tests/browser/check.mjs --nerd
	npm --prefix landingpage run test:preview
	npm --prefix landingpage run test:browser

.PHONY: themes cli cli-check cli-release

themes:
	$(PYTHON) themes/generate.py

cli: themes
	go build -o dist/dewmono ./cmd/dewmono

cli-check: themes
	$(PYTHON) -m unittest discover -s themes
	go test ./...

cli-release: themes
	$(PYTHON) scripts/package_cli.py
	$(PYTHON) scripts/check_installers.py
	mkdir -p landingpage/dist
	cp dist/install landingpage/dist/install
