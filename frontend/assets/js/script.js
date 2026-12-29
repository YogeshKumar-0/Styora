// In assets/script.js
import API_CONFIG from './config.js';
const BASE_URL = API_CONFIG.BASE_URL;

document.addEventListener('DOMContentLoaded', () => {

    const cartCountElement = document.getElementById('cart-count');
    const cartItemsContainer = document.getElementById('cart-items-container');
    const subtotalPriceElement = document.getElementById('subtotal-price');
    const totalPriceElement = document.getElementById('total-price');
    const checkoutBtn = document.getElementById('checkout-btn');
    const shippingPriceElement = document.getElementById('shipping-price');

    // Load cart from localStorage or initialize an empty array
    let cart = JSON.parse(localStorage.getItem('shoppingCart')) || [];

    // Make core functions available globally
    window.saveCart = function () {
        localStorage.setItem('shoppingCart', JSON.stringify(cart));
        window.updateCartCount();
    }

    window.updateCartCount = function () {
        if (!cartCountElement) return;
        const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
        cartCountElement.textContent = totalItems;
    }

    window.addToCart = async function (product) {
        const existingItem = cart.find(item => String(item.id) === String(product.id));
        if (existingItem) {
            existingItem.quantity++;
        } else {
            cart.push({ ...product, quantity: 1 });
        }
        window.saveCart();

        // Sync with Backend if logged in; mark guest additions so they merge once on login
        const token = localStorage.getItem('authToken');
        if (token) {
            try {
                const res = await fetch(`${BASE_URL}/cart/add`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        productId: product.id,
                        quantity: 1
                    })
                });
                if (!res.ok) {
                    console.error('❌ Failed to sync cart item:', res.status);
                }
            } catch (err) {
                console.error('❌ Failed to sync cart:', err);
            }
        } else {
            localStorage.setItem('cartNeedsSync', 'true');
        }
    }

    function renderCartItems() {
        if (!cartItemsContainer) return;

        if (cart.length === 0) {
            cartItemsContainer.innerHTML = '<p class="text-center text-muted py-5">Your cart is empty.</p>';
        } else {
            cartItemsContainer.innerHTML = '';
            cart.forEach(item => {
                const itemElement = document.createElement('div');
                itemElement.className = 'cart-item';
                itemElement.innerHTML = `
                    <div class="row align-items-center">
                        <div class="col-4 col-md-2">
                            <img src="${item.image}" class="img-fluid rounded-3" alt="${item.name}" onerror="this.src='https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=100'">
                        </div>
                        <div class="col-8 col-md-4">
                            <h5 class="mb-1 fw-600 fs-6">${item.name}</h5>
                            <p class="text-muted extra-small mb-0">Signature Piece</p>
                        </div>
                        <div class="col-6 col-md-2 mt-3 mt-md-0">
                            <div class="input-group input-group-sm border rounded-pill overflow-hidden">
                                <input type="number" value="${item.quantity}" min="1" class="form-control border-0 text-center quantity-input" data-id="${item.id}" style="max-width: 60px;">
                            </div>
                        </div>
                        <div class="col-4 col-md-2 mt-3 mt-md-0 text-center text-md-start">
                            <p class="fw-700 mb-0 text-primary">Rs. ${(item.price * item.quantity).toFixed(2)}</p>
                        </div>
                        <div class="col-2 col-md-2 mt-3 mt-md-0 text-end">
                            <button class="btn btn-link text-danger remove-btn p-0" data-id="${item.id}">
                                <i class="fa-regular fa-trash-can"></i>
                            </button>
                        </div>
                    </div>
                `;
                cartItemsContainer.appendChild(itemElement);
            });
        }
        updateOrderSummary();
    }

    function updateOrderSummary() {
        if (!subtotalPriceElement || !totalPriceElement || !shippingPriceElement) return;

        const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
        const shipping = cart.length > 0 ? 50.00 : 0;
        const total = subtotal + shipping;

        subtotalPriceElement.textContent = `Rs. ${subtotal.toFixed(2)}`;
        shippingPriceElement.textContent = `Rs. ${shipping.toFixed(2)}`;
        totalPriceElement.textContent = `Rs. ${total.toFixed(2)}`;
    }

    async function syncCartFromBackend() {
        const token = localStorage.getItem('authToken');
        if (!token) return;

        try {
            // Only upload localStorage items ONCE when they were added while logged out.
            // Re-uploading on every page load used to add local quantities on top of DB quantities (doubling the cart).
            const needsSync = localStorage.getItem('cartNeedsSync') === 'true';
            const localCart = JSON.parse(localStorage.getItem('shoppingCart')) || [];
            if (needsSync && localCart.length > 0) {
                let allSynced = true;
                for (const item of localCart) {
                    const addRes = await fetch(`${BASE_URL}/cart/add`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            productId: item.id,
                            quantity: item.quantity
                        })
                    });
                    if (!addRes.ok) allSynced = false;
                }
                if (allSynced) {
                    localStorage.removeItem('cartNeedsSync');
                }
            }

            // Always treat the backend DB as the single source of truth when logged in
            const response = await fetch(`${BASE_URL}/cart`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const backendItems = await response.json();
                cart = backendItems.map(item => ({
                    id: item.product.id.toString(),
                    cartItemId: item.id,
                    name: item.product.name,
                    price: item.product.price,
                    image: item.product.imageUrl,
                    quantity: item.quantity
                }));
                saveCart();
                if (cartItemsContainer) renderCartItems();
            }
        } catch (err) {
            console.error('❌ Failed to fetch/sync backend cart:', err);
        }
    }

    // --- Homepage Essentials Injection ---
    const essentialsContainer = document.getElementById('essentials-container');
    if (essentialsContainer) {
        fetch(`${BASE_URL}/products`)
            .then(res => res.json())
            .then(products => {
                const headliners = products.slice(0, 4);
                essentialsContainer.innerHTML = headliners.map(p => `
                    <div class="col-12 col-sm-6 col-lg-3 mb-4">
                        <div class="card product-card h-100" data-id="${p.id}" data-name="${p.name}" data-price="${p.price}" data-image="${p.imageUrl}">
                            <div class="position-relative overflow-hidden">
                                <img src="${p.imageUrl}" class="card-img-top" alt="${p.name}" onerror="this.src='https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=600'">
                            </div>
                            <div class="card-body">
                                <p class="text-muted extra-small text-uppercase mb-1">${p.category}</p>
                                <h5 class="card-title">${p.name}</h5>
                                <p class="price-tag mb-0">Rs. ${p.price}</p>
                                <button class="btn btn-link p-0 mt-3 text-primary fw-bold text-decoration-none add-to-cart-btn">
                                    <i class="fa-solid fa-plus-circle me-1"></i> Add to Bag
                                </button>
                            </div>
                        </div>
                    </div>
                `).join('');

                essentialsContainer.querySelectorAll('.add-to-cart-btn').forEach(btn => {
                    btn.addEventListener('click', function () {
                        const card = this.closest('.product-card');
                        const product = {
                            id: card.getAttribute('data-id'),
                            name: card.getAttribute('data-name'),
                            price: parseFloat(card.getAttribute('data-price')),
                            image: card.getAttribute('data-image')
                        };
                        window.addToCart(product);
                    });
                });

                // Re-bind cursor hover events for newly injected dynamic products
                if (typeof window.rebindCursorEvents === 'function') {
                    window.rebindCursorEvents();
                }
            })
            .catch(err => {
                console.error('Error loading essentials:', err);
                essentialsContainer.innerHTML = '<p class="text-center text-muted py-5">Collections are temporarily private.</p>';
            });
    }

    // --- Global Event Listeners ---
    if (cartItemsContainer) {
        cartItemsContainer.addEventListener('click', async (e) => {
            if (e.target.closest('.remove-btn')) {
                const button = e.target.closest('.remove-btn');
                const id = button.dataset.id;
                const removedItem = cart.find(item => String(item.id) === String(id));
                cart = cart.filter(item => String(item.id) !== String(id));
                saveCart();
                renderCartItems();

                const token = localStorage.getItem('authToken');
                if (token && removedItem && removedItem.cartItemId) {
                    try {
                        await fetch(`${BASE_URL}/cart/remove/${removedItem.cartItemId}`, {
                            method: 'DELETE',
                            headers: { 'Authorization': `Bearer ${token}` }
                        });
                    } catch (err) {
                        console.error('❌ Failed to remove item from backend cart:', err);
                    }
                }
            }
        });

        cartItemsContainer.addEventListener('change', async (e) => {
            if (e.target.classList.contains('quantity-input')) {
                const input = e.target;
                const id = input.dataset.id;
                const newQuantity = parseInt(input.value);

                const itemToUpdate = cart.find(item => String(item.id) === String(id));
                if (itemToUpdate && newQuantity > 0) {
                    itemToUpdate.quantity = newQuantity;
                    saveCart();
                    renderCartItems();

                    const token = localStorage.getItem('authToken');
                    if (token) {
                        try {
                            await fetch(`${BASE_URL}/cart/update`, {
                                method: 'PUT',
                                headers: {
                                    'Content-Type': 'application/json',
                                    'Authorization': `Bearer ${token}`
                                },
                                body: JSON.stringify({
                                    productId: id,
                                    quantity: newQuantity
                                })
                            });
                        } catch (err) {
                            console.error('❌ Failed to update cart quantity:', err);
                        }
                    }
                }
            }
        });
    }

    if (checkoutBtn) {
        checkoutBtn.addEventListener('click', () => {
            if (cart.length > 0) {
                window.location.href = 'checkout.html';
            } else {
                alert('Your cart is empty.');
            }
        });
    }

    syncCartFromBackend();
    updateCartCount();
    if (cartItemsContainer) renderCartItems();
});