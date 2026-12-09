# Nightly pg_dump for the home server: Postgres client tools plus
# docker/backup.sh as the default entrypoint. Published as
# ghcr.io/krotovic-com/ladlewise-backup by the Image workflow.
# Keep the major version in step with the postgres service in compose.yml.
FROM postgres:17-alpine

ENV TZ=Europe/Prague \
    BACKUP_AT=03:00 \
    BACKUP_KEEP_DAYS=14

COPY --chmod=755 backup.sh /usr/local/bin/backup.sh
RUN mkdir -p /backups
VOLUME /backups

ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD []
