up:
	docker compose up --build
test:
	docker compose run --rm api pytest -q
etl:
	docker compose exec api python -m etl.pipeline --full
snapshot:
	docker compose exec api python -m etl.lakehouse
