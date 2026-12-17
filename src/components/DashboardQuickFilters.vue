<template>
    <div class="dashboard-quick-filters mb-3">
        <div class="filter-pills" role="group" aria-label="Quick filters">
            <button
                v-for="filter in filters"
                :key="filter.value"
                type="button"
                class="btn btn-sm filter-pill"
                :class="activeFilter === filter.value ? 'btn-primary active' : 'btn-outline-normal'"
                @click="$emit('update:activeFilter', filter.value)"
            >
                {{ filter.label }}
            </button>
        </div>

        <div class="quick-search">
            <input
                :value="searchText"
                type="search"
                class="form-control"
                placeholder="Cari monitor, grup, atau pesan..."
                aria-label="Pencarian cepat dashboard"
                @input="$emit('update:searchText', $event.target.value)"
            />
        </div>
    </div>
</template>

<script>
export default {
    name: "DashboardQuickFilters",
    props: {
        activeFilter: {
            type: String,
            default: "all",
        },
        searchText: {
            type: String,
            default: "",
        },
    },
    emits: ["update:activeFilter", "update:searchText"],
    data() {
        return {
            filters: [
                { value: "all", label: "All" },
                { value: "down", label: "Down Only" },
                { value: "pending", label: "Pending" },
                { value: "maintenance", label: "Maintenance" },
            ],
        };
    },
};
</script>

<style lang="scss" scoped>
.dashboard-quick-filters {
    display: flex;
    align-items: center;
    gap: 12px;
}

.filter-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.filter-pill {
    border-radius: 50rem;
    white-space: nowrap;
}

.quick-search {
    flex: 1 1 220px;
    min-width: 220px;
}

@media (max-width: 767.98px) {
    .dashboard-quick-filters {
        align-items: stretch;
        flex-direction: column;
    }

    .quick-search {
        width: 100%;
        min-width: 0;
    }
}
</style>
